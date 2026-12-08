
import { useEffect, useState } from "react";
import "../SecondPage/secondpage.css";
import "./status.css";
import CustomerNavigation from "../CustomerNavigation";

const rs = (n) => "Rs. " + n.toLocaleString("en-US");

const STEP_NAMES = ["Order Received", "Preparing", "Ready", "Served"];

function StatusPage({
  table,
  orders,
  loading = false,
  error = "",
  onRetry,
  cartCount,
  onClearServed,
  onNavigate,
  onBack,
}) {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  const tableOrders = orders.filter(
    (order) => String(order.tableNumber ?? order.table).trim() === String(table).trim()
  );
  const activeOrders = tableOrders.filter((order) => order.statusLabel !== "Cancelled");
  const totalAmount = activeOrders.reduce((sum, order) => sum + (order.totalAmount ?? order.price * order.qty), 0);
  const inKitchen = activeOrders.filter((order) => order.step < 3).length;
  const servedCount = activeOrders.filter((order) => order.step === 3).length;

  return (
    <div className="sp-page status-page">

      
      <CustomerNavigation
        activePage="status"
        table={table}
        cartCount={cartCount}
        onNavigate={onNavigate}
        onBack={onBack}
      />

    
      <header className="status-title-area">
        <p className="status-small-title">LIVE KITCHEN UPDATES</p>
        <h1 className="status-title">Order Status</h1>
        <p className="status-subtitle">
          Track your food from the kitchen to your table.
        </p>
      </header>

      {loading && <p role="status">Loading your order status…</p>}
      {error && (
        <div className="status-load-error" role="alert">
          <p>{error}</p>
          <button className="status-green-button" type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {!loading && (
        <div className="status-content">

          {/* SUMMARY */}
          <div className="status-summary-box">
            <div className="status-summary-item">
              <strong>{activeOrders.length}</strong>
              <span>Orders</span>
            </div>

            <div className="status-summary-item">
              <strong>{inKitchen}</strong>
              <span>In kitchen</span>
            </div>

            <div className="status-summary-item">
              <strong>{servedCount}</strong>
              <span>Served</span>
            </div>

            <div className="status-summary-item">
              <strong>{rs(totalAmount)}</strong>
              <span>Total</span>
            </div>
          </div>

          {tableOrders.length === 0 && (
            <div className="status-empty-box">
              <div className="status-empty-icon">🧾</div>
              <h2>No active orders</h2>
              <p>No active orders. Browse the menu to place one.</p>
              <button className="status-green-button" onClick={() => onNavigate("menu")}>
                Go to Menu
              </button>
            </div>
          )}

          {tableOrders.map((o) => (
            <div className={"status-order-card" + (o.statusLabel === "Cancelled" ? " cancelled" : "")} key={o.id}>

              <div className="status-order-top">
                <div className="status-order-emoji">{o.emoji}</div>

                <div className="status-order-info">
                  <h4 className="status-order-name">{o.name}</h4>
                  <p className="status-order-small">
                    Order #{o.number} · Table {o.table} · Placed at {o.time}
                  </p>
                  {o.restaurantName && (
                    <p className="status-order-small">{o.restaurantName}</p>
                  )}
                  <p className="status-order-small">
                    {o.statusLabel === "Cancelled"
                        ? "Sorry, this order was cancelled."
                        : o.statusLabel === "Served"
                          ? "Enjoy your meal!"
                          : o.statusLabel === "Ready"
                            ? "Your order is ready and will be served shortly."
                            : o.statusLabel === "Preparing"
                              ? now
                                ? `Your food is being prepared. Estimated ready in ${Math.max(
                                  0,
                                  Math.ceil(
                                    (new Date(o.estimatedReadyAt || now).getTime() - now) /
                                      60_000
                                  )
                                )} min.`
                                : "Your food is being prepared."
                              : "We have received your order. Waiting for the kitchen to confirm."}
                    </p>
                </div>

                <div className="status-order-right">
                  <div className="status-order-price">{rs(o.totalAmount ?? o.price * o.qty)}</div>

                  <span className={"status-pill " + (o.statusLabel === "Served" ? "served" : "") + (o.statusLabel === "Cancelled" ? " cancelled" : "")}>
                    {o.statusLabel || STEP_NAMES[o.step]}
                  </span>
                </div>
              </div>

              {o.items.length > 0 && (
                <ul className="status-order-items">
                  {o.items.map((item, index) => {
                    const addOnTotal = (item.addOns || []).reduce((sum, addOn) => sum + addOn.price, 0);
                    const customizations = [
                      ...(item.addOns || []).map((addOn) => `+ ${addOn.name}`),
                      ...(item.removedIngredients || []).map((ingredient) => `No ${ingredient}`),
                      item.drink && `Drink: ${item.drink}`,
                      item.specialInstructions && `Note: ${item.specialInstructions}`,
                    ].filter(Boolean);
                    return (
                      <li key={`${o.id}-${item.name}-${index}`}>
                        <div className="status-order-item-line">
                          <span>{item.name} × {item.quantity}</span>
                          <strong>{rs((item.price + addOnTotal) * item.quantity)}</strong>
                        </div>
                        {customizations.length > 0 && (
                          <p>{customizations.join(" · ")}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              
              <div className="status-segments">
                {STEP_NAMES.map((name, i) => (
                  <div
                    key={name}
                    className={
                      "status-segment " +
                      (o.statusLabel !== "Cancelled" && (o.step === 3 || i < o.step)
                        ? "done"
                        : o.statusLabel !== "Cancelled" && i === o.step
                        ? "current"
                        : "")
                    }
                  >
                    <div className="status-segment-bar"></div>
                    <p>{name}</p>
                  </div>
                ))}
              </div>

            </div>
          ))}

          <div className="status-buttons-row">
            <button className="status-light-button" onClick={() => onNavigate("menu")}>
              + Order more
            </button>

            {servedCount > 0 && (
              <button
                className="status-green-button"
                onClick={onClearServed}
              >
                Clear served orders
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default StatusPage;
