
import { useEffect, useState } from "react";
import "./ordering.css";
import { API_BASE_URL, apiFetch as fetch } from "../../config/api";
import { useTables } from "../tablenumber";
import CustomizationModal from "../CustomizationModal";

const TABLE_SESSION_STORAGE_KEY = "dineconnect_table_sessions";

const getTableSessionKey = (restaurantId, table) =>
  `session_${restaurantId}_${String(table).trim()}`;

const readTableSession = (restaurantId, table) => {
  try {
    const sessions = JSON.parse(localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}");
    return sessions[getTableSessionKey(restaurantId, table)] || "";
  } catch {
    return "";
  }
};

const saveTableSession = (restaurantId, table, token) => {
  const sessions = JSON.parse(localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}");
  sessions[getTableSessionKey(restaurantId, table)] = token;
  localStorage.setItem(TABLE_SESSION_STORAGE_KEY, JSON.stringify(sessions));
};

const clearTableSession = (restaurantId, table) => {
  const sessions = JSON.parse(localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}");
  delete sessions[getTableSessionKey(restaurantId, table)];
  localStorage.setItem(TABLE_SESSION_STORAGE_KEY, JSON.stringify(sessions));
};

function TenantOrdering({ restaurantSlug, table, onBack }) {
  const { refreshTables } = useTables();
  const [restaurant, setRestaurant] = useState(null);
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState([]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedImages, setFailedImages] = useState({});
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [customizeItem, setCustomizeItem] = useState(null);

  useEffect(() => {
    let active = true;

    fetch(`${API_BASE_URL}/api/public/restaurants/${encodeURIComponent(restaurantSlug)}/menu`)
      .then(async (response) => {
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to load restaurant menu.");
        }

        return result;
      })
      .then((result) => {
        if (!active) return;
        setRestaurant(result.restaurant);
        setMenu(result.menu);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantSlug]);

  useEffect(() => {
    if (!restaurantSlug || !restaurant?.id) return undefined;
    setReceipt(null);
    let active = true;
    const refreshStatus = async () => {
      try {
        const orderingSessionToken = readTableSession(restaurant.id, table);
        if (!orderingSessionToken) {
          if (active) setReceipt(null);
          return;
        }
        const response = await fetch(
          `${API_BASE_URL}/api/public/restaurants/${encodeURIComponent(restaurantSlug)}/orders?tableNumber=${encodeURIComponent(table)}&sessionId=${encodeURIComponent(orderingSessionToken)}`
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Unable to load order status.");
        if (active) {
          if (result.sessionClosed) {
            const sessions = JSON.parse(localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}");
            delete sessions[getTableSessionKey(restaurant.id, table)];
            localStorage.setItem(TABLE_SESSION_STORAGE_KEY, JSON.stringify(sessions));
            setReceipt(null);
          } else if (!result.orders?.length) {
            setReceipt(null);
          } else {
            setReceipt(result.orders[0]);
          }
          setStatusError("");
        }
      } catch (error) {
        if (active) setStatusError(error.message || "Unable to refresh order status.");
      }
    };

    refreshStatus();
    const timer = setInterval(refreshStatus, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [restaurantSlug, restaurant?.id, table]);

  const addItem = (menuItem) => {
    setCart((current) => {
      const existing = current.find(
        (item) => (item.id || item.menuItemId) === menuItem._id
      );

      if (existing) {
        return current.map((item) =>
          (item.id || item.menuItemId) === menuItem._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...current,
        {
          id: menuItem._id,
          menuItemId: menuItem._id,
          name: menuItem.name,
          unitPrice: menuItem.price,
          quantity: 1,
        },
      ];
    });

    setReceipt(null);
  };

  const changeQuantity = (menuItemId, quantity) => {
    setCart((current) =>
      current
        .map((item) =>
          (item.id || item.menuItemId) === menuItemId
            ? { ...item, quantity }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const placeOrder = async () => {
    if (cart.length === 0) return;

    setError("");
    setSubmitting(true);

    try {
      const orderingSessionToken = readTableSession(restaurant.id, table);
      const requestUrl =
        `${API_BASE_URL}/api/public/restaurants/${encodeURIComponent(restaurantSlug)}/orders`;
      const requestBody = {
        restaurantId: restaurant?.id,
        tableNumber: table,
        tableId: table,
        totalPrice: cart.reduce(
          (sum, item) => sum + item.unitPrice * item.quantity,
          0
        ),
        status: "Order Received",
        items: cart.map((item) => ({
          itemId: item.menuItemId,
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          customizations: item.customizations || [],
          specialInstructions: item.specialInstructions || "",
        })),
      };
      const sendOrder = (sessionToken) =>
        fetch(requestUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...requestBody,
            ...(sessionToken
              ? { orderingSessionToken: sessionToken, sessionId: sessionToken }
              : {}),
          }),
        });

      let response = await sendOrder(orderingSessionToken);
      if (response.status === 409 && orderingSessionToken) {
        clearTableSession(restaurant.id, table);
        response = await sendOrder("");
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to place this order.");
      }

      if (result.sessionId || result.orderingSessionToken) {
        try {
          saveTableSession(
            restaurant.id,
            table,
            result.sessionId || result.orderingSessionToken
          );
        } catch {
          setStatusError("Order was placed, but this browser could not save its table session.");
        }
      }

      setReceipt(result.order);
      await refreshTables();
      setCart([]);
    } catch (orderError) {
      setError(orderError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submitCustomized = (item) => {
    setCart((current) => {
      const existing = current.find((entry) => entry.id === item.id);
      if (existing) {
        return current.map((entry) =>
          entry.id === item.id
            ? { ...entry, quantity: entry.quantity + item.qty }
            : entry
        );
      }

      return [
        ...current,
        {
          ...item,
          unitPrice: item.price,
          quantity: item.qty,
        },
      ];
    });
    setReceipt(null);
  };

  return (
    <main className="tenant-ordering-page">
      <header className="tenant-ordering-header">
        <button type="button" onClick={onBack}>
          ← Back
        </button>

        <button type="button" onClick={onBack}>
          Change restaurant
        </button>

        <h1>{restaurant?.name ?? "Restaurant menu"}</h1>

        <p>Ordering for Table {table}</p>
      </header>

      {error && (
        <p className="tenant-order-error" role="alert">
          {error}
        </p>
      )}
      {statusError && <p className="tenant-order-error" role="alert">{statusError}</p>}
      {loading && <p role="status">Loading menu…</p>}

      {receipt && (
        <div className="tenant-order-success" role="status">
          Order #{receipt.orderNumber} received.
          Current status: {receipt.status}.
        </div>
      )}

      {!loading && !error && menu.length === 0 && (
        <div className="tenant-menu-item">
          <p>No menu items are available right now.</p>
        </div>
      )}

      {!loading && menu.map((item) => (
        <article className="tenant-menu-item" key={item._id}>
          {item.image && !failedImages[item._id] ? (
            <img
              className="tenant-menu-image"
              src={item.image}
              alt={item.name}
              onError={() =>
                setFailedImages((current) => ({
                  ...current,
                  [item._id]: true,
                }))
              }
            />
          ) : (
            <div className="tenant-menu-image tenant-menu-image-placeholder">
              🍽️
            </div>
          )}

          <div>
            <small>{item.category}</small>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <strong>
              Rs. {item.price.toLocaleString("en-US")}
            </strong>
          </div>

          <button type="button" onClick={() => addItem(item)}>
            + Add to Order
          </button>
          {item.customizationEnabled !== false && (
            <button
              type="button"
              onClick={() => setCustomizeItem({
                customizationId: item._id,
                name: item.name,
                price: item.price,
              })}
            >
              Customize
            </button>
          )}
        </article>
      ))}

      {cart.length > 0 && (
        <section className="tenant-cart">
          <h2>My Order</h2>

          {cart.map((item) => (
            <div className="tenant-cart-row" key={item.id || item.menuItemId}>
              <span>
                {item.name} · Rs. {item.unitPrice.toLocaleString("en-US")}
              </span>

              <span>
                <button
                  type="button"
                  onClick={() =>
                    changeQuantity(item.id || item.menuItemId, item.quantity - 1)
                  }
                >
                  −
                </button>

                {" "}{item.quantity}{" "}

                <button
                  type="button"
                  onClick={() =>
                    changeQuantity(item.id || item.menuItemId, item.quantity + 1)
                  }
                >
                  +
                </button>
              </span>
            </div>
          ))}

          <p>
            Total: Rs.{" "}
            {cart
              .reduce(
                (sum, item) =>
                  sum + item.unitPrice * item.quantity,
                0
              )
              .toLocaleString("en-US")}
          </p>

          <button
            type="button"
            onClick={placeOrder}
            disabled={submitting}
          >
            {submitting ? "Sending order..." : "Place Order"}
          </button>
        </section>
      )}
      {customizeItem && (
        <CustomizationModal
          item={customizeItem}
          onClose={() => setCustomizeItem(null)}
          onSubmit={submitCustomized}
        />
      )}
    </main>
  );
}

export default TenantOrdering;
