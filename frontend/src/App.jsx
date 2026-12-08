
import { useState, useEffect, useRef } from "react";

import FirstPage from "./components/FirstPage/firstpage";
import SecondPage from "./components/SecondPage/secondpage";
import MenuPage from "./components/thirdpage/menu.jsx";
import OrderPage from "./components/fourthpage/order";
import StatusPage from "./components/fifthpage/status";
import LoginPage from "./components/sixthpage/login";
import ManagementPage from "./components/sixthpage/management";
import KitchenDashboard from "./components/sixthpage/kitchenDashboard";
import TenantOrdering from "./components/ordering/ordering";

import { API_BASE_URL, apiFetch as fetch } from "./config/api";
import { DEFAULT_ITEMS } from "./components/thirdpage/menu.js";
import { io } from "socket.io-client";

const TABLE_SESSION_STORAGE_KEY = "dineconnect_table_sessions";

const ORDER_STEP = {
  "order received": 0,
  pending: 0,
  received: 0,
  preparing: 1,
  ready: 2,
  completed: 3,
  served: 3,
  cancelled: 3,
};

// QR URL example:
// Example: ?restaurant=my-restaurant&table=05

const getUrlParams = () => {
  const params = new URLSearchParams(window.location.search);

  return {
    slug: (params.get("restaurant") || "").trim(),
    table: (params.get("table") || "").trim(),
  };
};

const normalizeOrder = (
  order,
  restaurantSlug,
  restaurantName = "",
  serverNow = null
) => {
  const statusLabel = {
    "Order Received": "Order Received",
    "Pending Confirmation": "Order Received",
    Confirmed: "Order Received",
    Pending: "Order Received",
    Received: "Order Received",
    Preparing: "Preparing",
    Ready: "Ready",
    Completed: "Served",
    Cancelled: "Cancelled",
  }[order.status] || order.status || "Received";

  const items = (order.items || []).map((item) => ({
    name: item.name,
    quantity: item.quantity,
    price: item.price,
    specialId: item.specialId || "",
    portionSize: item.portionSize || "",
    patty: item.patty || "",
    seasoning: item.seasoning || "",
    customizations: item.customizations || [],
    allergyNote: item.allergyNote || "",
    addOns: item.addOns || [],
    removedIngredients: item.removedIngredients || [],
    drink: item.drink || "",
    specialInstructions: item.specialInstructions || "",
  }));

  return {
    id: String(order._id),
    orderId: String(order._id),
    restaurantSlug,
    restaurantName,
    number: order.orderNumber,
    table: order.tableNumber,
    tableNumber: order.tableNumber,
    name: items
      .map((item) => `${item.name} × ${item.quantity}`)
      .join(", "),
    items,
    qty: items.reduce(
      (sum, item) => sum + item.quantity,
      0
    ),
    price: order.totalAmount,
    totalAmount: order.totalAmount,
    sourceStatus: order.status,
    estimatedMinutes: order.estimatedMinutes ?? null,
    prepTimeMinutes: order.prepTimeMinutes ?? order.estimatedMinutes ?? null,
    confirmedAt: order.confirmedAt ?? null,
    preparingStartedAt: order.preparingStartedAt ?? null,
    estimatedReadyAt: order.estimatedReadyAt ?? null,
    readyAt: order.readyAt ?? null,
    serverNow,
    serverReceivedAt: Date.now(),
    emoji: "🍽️",
    time: new Date(order.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    step: ORDER_STEP[statusLabel.toLowerCase()] ?? 0,
    statusLabel,
  };
};

const tableSessionKey = (restaurantId, tableNumber) =>
  `session_${restaurantId}_${String(tableNumber).trim()}`;

const readTableSession = (restaurantId, tableNumber) => {
  try {
    const sessions = JSON.parse(
      localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}"
    );

    return (
      sessions[tableSessionKey(restaurantId, tableNumber)] || ""
    );
  } catch {
    return "";
  }
};

const saveTableSession = (
  restaurantId,
  tableNumber,
  token
) => {
  const sessions = JSON.parse(
    localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}"
  );

  sessions[tableSessionKey(restaurantId, tableNumber)] = token;

  localStorage.setItem(
    TABLE_SESSION_STORAGE_KEY,
    JSON.stringify(sessions)
  );
};

const clearTableSession = (restaurantId, tableNumber) => {
  const sessions = JSON.parse(
    localStorage.getItem(TABLE_SESSION_STORAGE_KEY) || "{}"
  );
  delete sessions[tableSessionKey(restaurantId, tableNumber)];
  localStorage.setItem(TABLE_SESSION_STORAGE_KEY, JSON.stringify(sessions));
};

// Convert backend menu items into frontend format.
const normalizeMenuItem = (item) => {
  const mongoId = String(item._id || item.id || "");

  return {
    ...item,
    id: mongoId,
    menuItemId: mongoId,
    name: item.name,
    price: Number(item.price) || 0,
  };
};

const getDemoMenuItems = () =>
  DEFAULT_ITEMS.map((item) => ({
    ...item,
    id: `demo-menu-${item.id}`,
    menuItemId: `demo-menu-${item.id}`,
  }));

// Only two staff login roles.
const pageForRole = (role) => {
  if (role === "admin") return "admin";
  if (role === "kitchen") return "kitchen";

  return "first";
};

const navigate = (path, { replace = false } = {}) => {
  if (replace) {
    window.history.replaceState(null, "", path);
  } else {
    window.history.pushState(null, "", path);
  }
};

const loginChoiceButtonStyle = {
  width: "100%",
  padding: "15px",
  marginBottom: "14px",
  border: "1px solid #0f4125",
  borderRadius: "10px",
  background: "#ffffff",
  color: "#0f4125",
  fontSize: "16px",
  fontWeight: 600,
  cursor: "pointer",
  transition: "all 0.3s ease",
};

function App() {
  const [page, setPage] = useState(() => {
    const { slug } = getUrlParams();

    // QR scan opens the customer menu directly.
    if (slug) return "menu";

    return "first";
  });

  const [sessionUser, setSessionUser] = useState(null);

  const [table, setTable] = useState(
    () => getUrlParams().table || "05"
  );

  const [selectedRestaurant, setSelectedRestaurant] = useState(
    () => getUrlParams().slug
  );
  const [selectedRestaurantId, setSelectedRestaurantId] = useState("");
  const [restaurantResolutionError, setRestaurantResolutionError] = useState("");

  const [cart, setCart] = useState([]);

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersRetryCount, setOrdersRetryCount] = useState(0);

  const [ordersError, setOrdersError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [message, setMessage] = useState("");
  const previousOrderStatuses = useRef(new Map());
  const customerHiddenOrderIds = useRef(new Set());
  const activeSocket = useRef(null);

  const [menuItems, setMenuItems] = useState(getDemoMenuItems);
  const [hasRestaurantMenu, setHasRestaurantMenu] = useState(false);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuLoadError, setMenuLoadError] = useState("");

  // Restore Admin or Kitchen Staff login session.
  useEffect(() => {
    if (window.location.pathname === "/support") {
      window.history.replaceState(null, "", "/");
    }

    fetch(`${API_BASE_URL}/api/auth/me`, {
      credentials: "include",
    })
      .then(async (response) => {
        if (response.status === 401) return null;

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to restore session."
          );
        }

        return result.user;
      })
      .then((user) => {
        if (!user) return;

        // Only Admin and Kitchen Staff can access staff dashboards.
        if (!["admin", "kitchen"].includes(user.role)) {
          return;
        }

        setSessionUser(user);
        setPage(pageForRole(user.role));
      })
      .catch(() => {
        setMessage(
          "Could not restore your previous sign-in."
        );
      });
  }, []);

  useEffect(() => {
    if (selectedRestaurant) return undefined;

    let active = true;
    fetch(`${API_BASE_URL}/api/public/default-restaurant`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || "Unable to identify a restaurant for ordering.");
        }
        return result.restaurant;
      })
      .then((restaurant) => {
        if (!active) return;
        setSelectedRestaurant(restaurant.slug);
        setSelectedRestaurantId(String(restaurant.id));
        setRestaurantResolutionError("");
      })
      .catch((error) => {
        if (active) {
          setRestaurantResolutionError(
            error.message || "Unable to identify a restaurant for ordering."
          );
          setMenuLoadError(
            error.message || "Unable to identify a restaurant for ordering."
          );
          setMenuLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedRestaurant]);

  // Load restaurant menu.
  useEffect(() => {
    if (!selectedRestaurant) return undefined;

    let active = true;

    const MENU_URL =
      `${API_BASE_URL}/api/public/restaurants/` +
      `${encodeURIComponent(selectedRestaurant)}/menu`;

    setMenuLoading(true);
    setMenuLoadError("");

    fetch(MENU_URL)
      .then(async (response) => {
        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to load the menu."
          );
        }

        return result;
      })
      .then((result) => {
        if (!active) return;

        const list = Array.isArray(result)
          ? result
          : result.menuItems ||
            result.items ||
            result.foodItems ||
            result.menu ||
            [];

        if (result.restaurant?.id) {
          setSelectedRestaurantId(String(result.restaurant.id));
        }

        if (!list.length) {
          setHasRestaurantMenu(false);
          setMenuItems(getDemoMenuItems());
          setMenuLoadError(
            "This restaurant has no menu items yet."
          );
          return;
        }

        setMenuItems(list.map(normalizeMenuItem));
        setHasRestaurantMenu(true);
      })
      .catch((error) => {
        if (active) {
          setHasRestaurantMenu(false);
          setMenuItems(getDemoMenuItems());
          setMenuLoadError(
            error.message || "Unable to load the menu."
          );
        }
      })
      .finally(() => {
        if (active) setMenuLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedRestaurant]);

  // Keep the customer order status scoped to this table and its active session.
  useEffect(() => {
    if (!selectedRestaurant || !selectedRestaurantId || !table) {
      setOrders([]);
      setOrdersLoading(false);
      return undefined;
    }

    let active = true;
    const cancellationTimers = new Map();
    let socket;

    const loadOrders = async () => {
      let requestUrl = "";
      let responseStatus = null;
      let responseBody = null;
      try {
        const sessionId = readTableSession(selectedRestaurantId, table);
        const query = new URLSearchParams({
          table,
          restaurantId: selectedRestaurantId,
        });
        if (sessionId) query.set("sessionId", sessionId);

        requestUrl = `${API_BASE_URL}/api/public/orders?${query}`;
        const response = await fetch(requestUrl);
        responseStatus = response.status;
        responseBody = await response.text();
        if (!response.ok) {
          throw new Error(`Order status request failed (${response.status}).`);
        }
        const result = JSON.parse(responseBody);
        if (!active) return;

        const restored = (result.orders || [])
          .filter((order) => !customerHiddenOrderIds.current.has(String(order._id)))
          .map((order) =>
            normalizeOrder(
              order,
              selectedRestaurant,
              result.restaurantName || "",
              result.serverNow
            )
          );
        let statusToast = "";
        restored.forEach((order) => {
          const previousStatus = previousOrderStatuses.current.get(order.orderId);
          if (previousStatus && previousStatus !== order.sourceStatus) {
            if (
              order.sourceStatus === "Confirmed" ||
              (order.sourceStatus === "Preparing" &&
                ["Order Received", "Pending Confirmation", "Pending", "Received"].includes(previousStatus))
            ) {
              statusToast = `Order #${order.number} has been confirmed.`;
            } else if (order.sourceStatus === "Ready") {
              statusToast = `Order #${order.number} is ready!`;
            }
          }
          previousOrderStatuses.current.set(order.orderId, order.sourceStatus);
        });
        if (statusToast) setMessage(statusToast);

        setOrders(restored);
        setOrdersError("");
      } catch (error) {
        if (active) {
          console.error("Unable to refresh customer order status:", {
            url: requestUrl,
            status: responseStatus,
            responseBody,
            error,
          });
          setOrdersError(
            `We couldn't load orders for Table ${table}. Please try again shortly.`
          );
        }
      } finally {
        if (active) setOrdersLoading(false);
      }
    };

    loadOrders();
    const timer = setInterval(() => {
      if (!socket?.connected) loadOrders();
    }, 5000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") loadOrders();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (page === "status") {
      const sessionId = readTableSession(selectedRestaurantId, table);
      if (sessionId) {
        socket = io(API_BASE_URL, {
          withCredentials: true,
          transports: ["websocket", "polling"],
        });
        activeSocket.current = socket;
        socket.on("connect", () => {
          socket.emit("table:join", {
            restaurantId: selectedRestaurantId,
            tableNumber: table,
            sessionId,
          });
          loadOrders();
        });
        socket.on("order:updated", (event) => {
          if (
            event.restaurantId !== selectedRestaurantId ||
            event.tableNumber !== table ||
            event.sessionId !== sessionId
          ) {
            return;
          }

          const statusDetails = {
            "Order Received": { statusLabel: "Order Received", step: 0 },
            "Pending Confirmation": { statusLabel: "Order Received", step: 0 },
            Pending: { statusLabel: "Order Received", step: 0 },
            Received: { statusLabel: "Order Received", step: 0 },
            Confirmed: { statusLabel: "Order Received", step: 0 },
            Preparing: { statusLabel: "Preparing", step: 1 },
            Ready: { statusLabel: "Ready", step: 2 },
            Served: { statusLabel: "Served", step: 3 },
            Completed: { statusLabel: "Served", step: 3 },
            Cancelled: { statusLabel: "Cancelled", step: 3 },
          }[event.status];
          if (!statusDetails) return;

          const orderId = String(event.orderId);
          previousOrderStatuses.current.set(orderId, event.status);
          setOrders((current) =>
            current.map((order) =>
              order.orderId === orderId
                ? {
                    ...order,
                    sourceStatus: event.status,
                    estimatedReadyAt: event.estimatedReadyAt,
                    prepTimeMinutes: event.prepTimeMinutes,
                    estimatedMinutes: event.prepTimeMinutes,
                    updatedAt: event.updatedAt,
                    ...statusDetails,
                  }
                : order
            )
          );

          if (event.status === "Cancelled") {
            customerHiddenOrderIds.current.add(orderId);
            const cancellationTimer = window.setTimeout(() => {
              customerHiddenOrderIds.current.delete(orderId);
              cancellationTimers.delete(orderId);
              if (active) loadOrders();
            }, 5000);
            cancellationTimers.set(orderId, cancellationTimer);
          } else {
            loadOrders();
          }
        });
      }
    }

    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      socket?.disconnect();
      if (activeSocket.current === socket) {
        activeSocket.current = null;
      }
      cancellationTimers.forEach((cancellationTimer) =>
        window.clearTimeout(cancellationTimer)
      );
    };
  }, [selectedRestaurant, selectedRestaurantId, table, page, ordersRetryCount]);

  // Add food to cart.
  const addToCart = (item) => {
    setOrderError("");

    setCart((old) => {
      const existingItem = old.find(
        (i) => i.id === item.id
      );

      if (existingItem) {
        return old.map((i) =>
          i.id === item.id
            ? { ...i, qty: i.qty + (item.qty || 1) }
            : i
        );
      }

      return [...old, { ...item, qty: item.qty || 1 }];
    });

    setMessage(
      "✓ " + item.name + " added to My Order"
    );
  };

  const addCustomizedToCart = (item) => {
    addToCart(item);
    setPage("order");
  };

  // Submit customer order.
  const submitOrder = async (items) => {
    setOrderError("");

    if (!items.length) {
      setOrderError(
        "Select menu items before placing your order."
      );
      return;
    }

    if (!selectedRestaurant || !selectedRestaurantId) {
      setOrderError(
        restaurantResolutionError ||
          "A restaurant could not be identified. Please scan a restaurant QR code or try again."
      );
      return;
    }

    if (items.some((item) => !item.menuItemId)) {
      setOrderError(
        "The selected menu items are unavailable. Please return to the menu and try again."
      );
      return;
    }

    setSubmittingOrder(true);

    const requestUrl =
      `${API_BASE_URL}/api/public/restaurants/` +
      `${encodeURIComponent(selectedRestaurant)}/orders`;
    const requestController = new AbortController();
    const requestTimeout = setTimeout(() => requestController.abort(), 30000);

    try {
      const orderingSessionToken = readTableSession(
        selectedRestaurantId,
        table
      );

      let persistenceWarning = "";

      const requestBody = {
        tableNumber: table,
        restaurantId: selectedRestaurantId,
        tableId: table,
        totalPrice: items.reduce(
          (sum, item) => sum + Number(item.price || 0) * item.qty,
          0
        ),
        specialInstructions: items
          .map((item) => item.specialInstructions || "")
          .filter(Boolean)
          .join("; ")
          .slice(0, 120),
        status: "Order Received",
        items: items.map((item) => ({
          itemId: item.menuItemId,
          menuItemId: item.menuItemId,
          quantity: item.qty,
          customizations: (item.customizations || []).map((customization) =>
            customization.optionId === "quantity"
              ? { ...customization, value: item.qty }
              : customization
          ),
          addOns: (item.addOns || []).map(
            (addOn) =>
              typeof addOn === "string"
                ? addOn
                : addOn.id
          ),
          removedIngredients:
            item.removedIngredients || [],
          drink: item.drink || "",
          specialInstructions:
            item.specialInstructions || "",
        })),
      };
      const sendOrder = (sessionToken) =>
        fetch(requestUrl, {
          signal: requestController.signal,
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
        clearTableSession(selectedRestaurantId, table);
        response = await sendOrder("");
      }

      const responseBody = await response.text();
      let result;
      try {
        result = responseBody ? JSON.parse(responseBody) : {};
      } catch {
        throw new Error(
          `Order API returned an invalid response (HTTP ${response.status}): ${responseBody.slice(0, 300) || "empty response"}`
        );
      }

      if (!response.ok) {
        throw new Error(
          `Order API rejected the request (HTTP ${response.status}): ${result.message || responseBody || "No error details returned."}`
        );
      }

      if (!result.order?._id) {
        throw new Error("Order API reported success but did not return a saved order.");
      }

      if (result.sessionId || result.orderingSessionToken) {
        try {
          saveTableSession(
            selectedRestaurantId,
            table,
            result.sessionId || result.orderingSessionToken
          );
        } catch {
          persistenceWarning =
            "This browser could not save the table session, so additional orders may not be available.";
        }
      }

      const placedOrder = normalizeOrder(
        result.order,
        selectedRestaurant,
        result.restaurantName || "",
        result.serverNow
      );
      previousOrderStatuses.current.set(placedOrder.orderId, placedOrder.sourceStatus);

      setOrdersError(persistenceWarning);

      setOrders((current) => [
        placedOrder,
        ...current.filter(
          (order) =>
            order.orderId !== placedOrder.orderId
        ),
      ]);

      setCart([]);
      setMessage("Order placed successfully");
      setPage("status");
    } catch (error) {
      console.error("Unable to place customer order:", {
        url: requestUrl,
        name: error.name,
        message: error.message,
        error,
      });
      setOrderError(
        error.name === "AbortError"
          ? "The order request timed out after 30 seconds. Please check the backend and try again."
          : error.message === "Failed to fetch"
            ? `Unable to reach the ordering service at ${requestUrl}. Check that the backend is running and try again.`
            : error.message || "Unable to place your order. Please try again."
      );
    } finally {
      clearTimeout(requestTimeout);
      setSubmittingOrder(false);
    }
  };

  const orderNow = (item) => {
    addToCart(item);
    setPage("order");
  };

  // Change quantity.
  const changeQty = (id, amount) => {
    setCart((old) =>
      old
        .map((item) =>
          item.id === id
            ? { ...item, qty: item.qty + amount }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  // Remove item.
  const removeItem = (id) => {
    setCart((old) =>
      old.filter((item) => item.id !== id)
    );

    setMessage("Item removed from My Order");
  };

  // Place order.
  const placeOrder = () => {
    if (cart.length === 0) {
      setMessage(
        "Please add items before placing your order"
      );
      return;
    }

    return submitOrder(
      cart.map((item) => ({ ...item }))
    );
  };

  // Hide messages after 2 seconds.
  useEffect(() => {
    if (!message) return undefined;

    const timer = setTimeout(() => {
      setMessage("");
    }, 2000);

    return () => clearTimeout(timer);
  }, [message]);

  // Move demo order status.
  const nextStep = (id) => {
    setOrders((old) =>
      old.map((order) =>
        order.id === id && order.step < 3
          ? {
              ...order,
              step: order.step + 1,
            }
          : order
      )
    );
  };

  // Preserve the existing admin-only local list action.
  const clearServed = () => {
    setOrders(
      orders.filter(
        (order) => order.step < 3 && order.statusLabel !== "Cancelled"
      )
    );
  };

  // Clear terminal orders from this active customer session.
  const clearCustomerServed = async () => {
    const sessionId = readTableSession(selectedRestaurantId, table);
    if (!selectedRestaurant || !selectedRestaurantId || !sessionId) {
      setMessage("This table session is no longer available. Place a new order from the menu.");
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/public/restaurants/${encodeURIComponent(selectedRestaurant)}/orders/clear-served`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tableNumber: table, sessionId }),
        }
      );
      if (!response.ok) {
        throw new Error("Served orders could not be cleared.");
      }

      orders
        .filter((order) =>
          ["Served", "Completed", "Cancelled"].includes(order.sourceStatus)
        )
        .forEach((order) => customerHiddenOrderIds.current.add(order.orderId));
      setOrders((current) =>
        current.filter(
          (order) =>
            !["Served", "Completed", "Cancelled"].includes(order.sourceStatus)
        )
      );
      setMessage("Served orders cleared.");
    } catch (error) {
      console.error("Unable to clear served customer orders:", error);
      setMessage("We couldn't clear served orders just now. Please try again.");
    }
  };

  // ---- Admin menu management (stored in MongoDB Atlas) ----
  const ADMIN_MENU_URL = `${API_BASE_URL}/api/admin/menu-items`;
  const isMongoId = (value) => /^[a-f\d]{24}$/i.test(String(value));

  // Only send fields the API accepts. `image` is sent only when the admin changed it.
  const toMenuPayload = (food) => {
    const payload = {};
    ["name", "category", "description", "price", "available", "customizationEnabled"].forEach((key) => {
      if (food[key] !== undefined) payload[key] = food[key];
    });
    if (food.imageChanged) payload.image = food.img || "";
    return payload;
  };

  const menuRequest = async (url, options) => {
    const response = await fetch(url, {
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Menu request failed.");
    return result;
  };

  // Load the admin's menu (with images) from Atlas.
  useEffect(() => {
    if (sessionUser?.role !== "admin") return undefined;
    let active = true;

    menuRequest(ADMIN_MENU_URL)
      .then((list) => {
        if (active && Array.isArray(list) && list.length) {
          setMenuItems(list.map(normalizeMenuItem));
        }
      })
      .catch((error) => console.error("Unable to load admin menu:", error));

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser?.role]);

  // Update menu item.
  const updateMenuItem = async (id, changes) => {
    if (sessionUser?.role === "admin" && isMongoId(id)) {
      try {
        const { item } = await menuRequest(`${ADMIN_MENU_URL}/${id}`, {
          method: "PATCH",
          body: JSON.stringify(toMenuPayload(changes)),
        });
        setMenuItems((old) =>
          old.map((entry) => (entry.id === id ? normalizeMenuItem(item) : entry))
        );
      } catch (error) {
        window.alert(error.message);
      }
      return;
    }
    setMenuItems((old) =>
      old.map((item) => (item.id === id ? { ...item, ...changes } : item))
    );
  };

  // Delete menu item.
  const deleteMenuItem = async (id) => {
    if (sessionUser?.role === "admin" && isMongoId(id)) {
      try {
        await menuRequest(`${ADMIN_MENU_URL}/${id}`, { method: "DELETE" });
      } catch (error) {
        window.alert(error.message);
        return;
      }
    }
    setMenuItems((old) => old.filter((item) => item.id !== id));
  };

  // Add menu item.
  const addMenuItem = async (item) => {
    if (sessionUser?.role === "admin") {
      try {
        const { item: saved } = await menuRequest(ADMIN_MENU_URL, {
          method: "POST",
          body: JSON.stringify(toMenuPayload(item)),
        });
        setMenuItems((old) => [...old, normalizeMenuItem(saved)]);
      } catch (error) {
        window.alert(error.message);
      }
      return;
    }
    setMenuItems((old) => [...old, item]);
  };

  // Start customer ordering.
  const handleStart = (tableNumber) => {
    setCart([]);
    setOrders([]);
    setOrdersError("");
    previousOrderStatuses.current.clear();
    setTable(tableNumber);
    setOrderError("");
    setMenuLoadError("");
    setPage("menu");

    const { slug } = getUrlParams();
    if (slug) {
      if (slug !== selectedRestaurant) setSelectedRestaurantId("");
      setSelectedRestaurant(slug);
    }
  };

  const handleTableChange = (tableNumber) => {
    setCart([]);
    setOrders([]);
    setOrdersError("");
    previousOrderStatuses.current.clear();
    setTable(tableNumber);
  };

  // Logout Admin or Kitchen Staff.
  const logout = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/logout`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || "The server could not end the session.");
      }
    } catch (error) {
      setMessage(error.message || "Unable to contact the sign-out service.");
    } finally {
      activeSocket.current?.disconnect();
      activeSocket.current = null;
      setSessionUser(null);
      setPage("first");
      navigate("/", { replace: true });
    }
  };

  const cartCount = cart.reduce(
    (sum, item) => sum + item.qty,
    0
  );

  let screen;

  // Admin and Kitchen Staff login selection.
  if (page === "login-options") {
    screen = (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#fff8f0",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            padding: "36px 28px",
            borderRadius: "20px",
            background: "#ffffff",
            boxShadow: "0 12px 35px rgba(0,0,0,0.10)",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <h1
            style={{
              color: "#0f4125",
              margin: "0 0 8px",
            }}
          >
            DineConnect
          </h1>

          <p
            style={{
              color: "#777",
              margin: "0 0 28px",
            }}
          >
            Select your login type
          </p>

          <button
            type="button"
            style={loginChoiceButtonStyle}
            onClick={() => setPage("kitchen-login")}
            onMouseEnter={(event) => {
              event.currentTarget.style.background =
                "#0f4125";
              event.currentTarget.style.color =
                "#ffffff";
            }}
            onMouseLeave={(event) => {
              event.currentTarget.style.background =
                "#ffffff";
              event.currentTarget.style.color =
                "#0f4125";
            }}
            onFocus={(event) => {
              event.currentTarget.style.background =
                "#0f4125";
              event.currentTarget.style.color =
                "#ffffff";
            }}
            onBlur={(event) => {
              event.currentTarget.style.background =
                "#ffffff";
              event.currentTarget.style.color =
                "#0f4125";
            }}
          >
            Login as Kitchen Staff
          </button>

          <button
            type="button"
            style={loginChoiceButtonStyle}
            onClick={() => setPage("login")}
            onMouseEnter={(event) => {
              event.currentTarget.style.background =
                "#0f4125";
              event.currentTarget.style.color =
                "#ffffff";
            }}
            onMouseLeave={(event) => {
              event.currentTarget.style.background =
                "#ffffff";
              event.currentTarget.style.color =
                "#0f4125";
            }}
            onFocus={(event) => {
              event.currentTarget.style.background =
                "#0f4125";
              event.currentTarget.style.color =
                "#ffffff";
            }}
            onBlur={(event) => {
              event.currentTarget.style.background =
                "#ffffff";
              event.currentTarget.style.color =
                "#0f4125";
            }}
          >
            Login as Admin
          </button>

          <button
            type="button"
            onClick={() => setPage("first")}
            style={{
              marginTop: "22px",
              padding: "9px 16px",
              border: "none",
              background: "transparent",
              color: "#666666",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            ← Back to Home
          </button>
        </div>
      </div>
    );
  }

  // Admin and Kitchen Staff login.
  else if (
    page === "login" ||
    page === "kitchen-login"
  ) {
    if (sessionUser?.role === "admin") {
      screen = (
        <ManagementPage
          user={sessionUser}
          orders={orders}
          menuItems={menuItems}
          onNextStep={nextStep}
          onClearServed={clearServed}
          onUpdateItem={updateMenuItem}
          onDeleteItem={deleteMenuItem}
          onAddItem={addMenuItem}
          onLogout={logout}
        />
      );
    } else if (sessionUser?.role === "kitchen") {
      screen = (
        <KitchenDashboard
          user={sessionUser}
          onLogout={logout}
        />
      );
    } else {
      screen = (
        <LoginPage
          loginRole={
            page === "kitchen-login"
              ? "kitchen"
              : "admin"
          }
          onSuccess={(user) => {
            setSessionUser(user);
            setPage(pageForRole(user.role));
          }}
          onBack={() => setPage("login-options")}
        />
      );
    }
  }

  // Admin Dashboard.
  else if (page === "admin") {
    if (sessionUser?.role === "admin") {
      screen = (
        <ManagementPage
          user={sessionUser}
          orders={orders}
          menuItems={menuItems}
          onNextStep={nextStep}
          onClearServed={clearServed}
          onUpdateItem={updateMenuItem}
          onDeleteItem={deleteMenuItem}
          onAddItem={addMenuItem}
          onLogout={logout}
        />
      );
    } else {
      screen = (
        <LoginPage
          loginRole="admin"
          onSuccess={(user) => {
            setSessionUser(user);
            setPage(pageForRole(user.role));
          }}
          onBack={() => setPage("login-options")}
        />
      );
    }
  }

  // Kitchen Dashboard.
  else if (page === "kitchen") {
    if (sessionUser?.role === "kitchen") {
      screen = (
        <KitchenDashboard
          user={sessionUser}
          onLogout={logout}
        />
      );
    } else {
      screen = (
        <LoginPage
          loginRole="kitchen"
          onSuccess={(user) => {
            setSessionUser(user);
            setPage(pageForRole(user.role));
          }}
          onBack={() => setPage("login-options")}
        />
      );
    }
  }

  // Restaurant customer ordering.
  else if (page === "tenant-ordering") {
    screen = (
      <TenantOrdering
        restaurantSlug={selectedRestaurant}
        table={table}
        onBack={() => setPage("first")}
      />
    );
  }

  // Customer order status.
  else if (page === "status") {
    screen = (
      <StatusPage
        table={table}
        orders={orders}
        loading={ordersLoading}
        error={ordersError}
        onRetry={() => {
          setOrdersError("");
          setOrdersLoading(true);
          setOrdersRetryCount((count) => count + 1);
        }}
        cartCount={cartCount}
        onClearServed={clearCustomerServed}
        onNavigate={setPage}
        onBack={() => setPage("second")}
      />
    );
  }

  // Customer cart.
  else if (page === "order") {
    screen = (
      <OrderPage
        table={table}
        cart={cart}
        onChangeQty={changeQty}
        onRemove={removeItem}
        onPlaceOrder={placeOrder}
        submitting={submittingOrder}
        error={orderError}
        cartCount={cartCount}
        onNavigate={setPage}
        onBack={() => setPage("second")}
      />
    );
  }

  // Customer menu.
  else if (page === "menu") {
    screen = (
      <MenuPage
        table={table}
        cartCount={cartCount}
        items={menuItems}
        loading={menuLoading}
        error={menuLoadError}
        onAdd={addToCart}
        onSubmitCustomized={addCustomizedToCart}
        onNavigate={setPage}
        onBack={() => setPage("first")}
      />
    );
  }

  // Today's specials.
  else if (page === "second") {
    screen = (
      <SecondPage
        table={table}
        cartCount={cartCount}
        items={menuItems}
        loading={menuLoading}
        error={menuLoadError}
        orderError={orderError}
        useFallback={!selectedRestaurant || !hasRestaurantMenu}
        onAdd={addToCart}
        onOrderNow={orderNow}
        onSubmitCustomized={addCustomizedToCart}
        onBack={() => setPage("first")}
        onNavigate={setPage}
      />
    );
  }

  // Customer home page.
  else {
    screen = (
      <FirstPage
        table={table}
        restaurantSlug={getUrlParams().slug}
        onTableChange={handleTableChange}
        onStart={handleStart}
        onLogin={() => setPage("login-options")}
      />
    );
  }

  return (
    <>
      {screen}

      {message && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            background: "#0f4125",
            color: "white",
            padding: "12px 20px",
            borderRadius: 12,
            fontSize: 14,
            zIndex: 9999,
            boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
          }}
        >
          {message}
        </div>
      )}
    </>
  );
}

export default App;
