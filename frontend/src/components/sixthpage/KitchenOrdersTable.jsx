import { useEffect, useState } from "react";

const PREP_TIMES = [10, 15, 20, 30];
const STATUS_ORDER = {
  received: 0,
  preparing: 1,
  ready: 2,
  served: 3,
  cancelled: 4,
};

const createdAt = (order) =>
  new Date(order.createdAt || order.orderDate || 0).getTime();

const sortOrders = (orders) =>
  [...orders].sort((first, second) => {
    const firstStatus = first.status || "received";
    const secondStatus = second.status || "received";
    const phaseDifference =
      (STATUS_ORDER[firstStatus] ?? 5) - (STATUS_ORDER[secondStatus] ?? 5);
    if (phaseDifference) return phaseDifference;

    if (firstStatus === "preparing") {
      return (
        new Date(first.estimatedReadyAt || 0).getTime() -
        new Date(second.estimatedReadyAt || 0).getTime()
      );
    }

    return createdAt(first) - createdAt(second);
  });

const itemDescription = (item) =>
  [
    item.removedIngredients?.length > 0 &&
      `No ${item.removedIngredients.join(", ")}`,
    item.drink,
    item.specialInstructions,
    (item.customizations || [])
      .filter(
        (customization) =>
          !["quantity", "specialInstructions"].includes(customization.optionId)
      )
      .map((customization) => {
        const values = (customization.values || [])
          .map((value) => value.label)
          .filter(Boolean);
        const value = values.length
          ? values.join(", ")
          : Array.isArray(customization.value)
            ? customization.value.join(", ")
            : String(customization.value || "").trim();
        return value ? `${customization.label}: ${value}` : "";
      })
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(" · ");

function KitchenOrdersTable({ orders, onAction, emptyText, limit }) {
  const [prepTimes, setPrepTimes] = useState({});
  const [busyOrderId, setBusyOrderId] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  const sortedOrders = sortOrders(orders);
  const visibleOrders = limit ? sortedOrders.slice(0, limit) : sortedOrders;

  const performAction = async (order, action) => {
    if (busyOrderId) return;
    if (
      action === "cancel" &&
      !window.confirm(`Cancel order #${order.orderNumber}?`)
    ) {
      return;
    }

    setBusyOrderId(String(order._id));
    try {
      await onAction(
        order,
        action,
        prepTimes[order._id] ?? 15
      );
    } catch {
      // The dashboard reports request failures and restores the optimistic row.
    } finally {
      setBusyOrderId("");
    }
  };

  if (!visibleOrders.length) {
    return <div className="admin-empty-state">{emptyText}</div>;
  }

  return (
    <div className="admin-table-scroll kitchen-orders-scroll">
      <table className="admin-orders-table kitchen-orders-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Table</th>
            <th>Food items</th>
            <th>Qty</th>
            <th>Time</th>
            <th>Timing</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {visibleOrders.map((order) => {
            const status = order.status || "received";
            const isBusy = busyOrderId === String(order._id);
            const orderTime = createdAt(order);
            const prepTime = prepTimes[order._id] ?? 15;
            const waitingMinutes = now ? Math.ceil((now - orderTime) / 60_000) : 0;
            const remainingMs = order.estimatedReadyAt
              ? new Date(order.estimatedReadyAt).getTime() - now
              : 0;
            const minutesLeft = Math.ceil(remainingMs / 60_000);
            const delayedMinutes = Math.max(1, Math.ceil(Math.abs(remainingMs) / 60_000));

            return (
              <tr key={order._id}>
                <td>
                  <strong className="admin-order-number">#{order.orderNumber}</strong>
                </td>
                <td>
                  <span className="admin-table-cell">Table {order.tableNumber}</span>
                </td>
                <td>
                  <div className="admin-order-items">
                    {(order.items || []).map((item, index) => (
                      <span key={`${order._id}-${index}`}>
                        {item.name} × {item.quantity}
                        {itemDescription(item) && ` · ${itemDescription(item)}`}
                      </span>
                    ))}
                  </div>
                </td>
                <td>
                  {(order.items || []).reduce(
                    (total, item) => total + Number(item.quantity || 1),
                    0
                  )}
                </td>
                <td>
                  <span className="admin-time-cell">
                    {orderTime
                      ? new Date(orderTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </span>
                </td>
                <td>
                  {status === "received" && waitingMinutes > 5 && (
                    <span className="kitchen-timing-badge waiting">
                      Waiting {waitingMinutes} min
                    </span>
                  )}
                  {status === "preparing" && order.estimatedReadyAt && now > 0 && (
                    <span
                      className={`kitchen-timing-badge ${
                        remainingMs <= 0 ? "delayed" : "countdown"
                      }`}
                    >
                      {remainingMs > 0
                        ? `${minutesLeft} min left`
                        : `Delayed by ${delayedMinutes} min`}
                    </span>
                  )}
                </td>
                <td>
                  <span
                    className={`admin-status admin-status--${
                      status === "received" ? "new" : status
                    }`}
                  >
                    {{
                      received: "Order Received",
                      preparing: "Preparing",
                      ready: "Ready",
                      served: "Served",
                      cancelled: "Cancelled",
                    }[status] || status}
                  </span>
                </td>
                <td>
                  <div className="kitchen-order-actions">
                    {status === "received" && (
                      <>
                        <label className="kitchen-prep-label">
                          Prep time
                          <span className="kitchen-prep-chips">
                            {PREP_TIMES.map((minutes) => (
                              <button
                                key={minutes}
                                type="button"
                                className={`kitchen-prep-chip ${
                                  prepTime === minutes ? "is-selected" : ""
                                }`}
                                aria-pressed={prepTime === minutes}
                                disabled={isBusy}
                                onClick={() =>
                                  setPrepTimes((current) => ({
                                    ...current,
                                    [order._id]: minutes,
                                  }))
                                }
                              >
                                {minutes}
                              </button>
                            ))}
                            <span>min</span>
                          </span>
                        </label>
                        <button
                          className="admin-button kitchen-action-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => performAction(order, "accept")}
                        >
                          {isBusy ? <><span className="kitchen-spinner" />Starting…</> : "Accept & Start"}
                        </button>
                        <button
                          className="kitchen-cancel-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => performAction(order, "cancel")}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {status === "preparing" && (
                      <>
                        <button
                          className="admin-button kitchen-action-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => performAction(order, "ready")}
                        >
                          {isBusy ? <><span className="kitchen-spinner" />Updating…</> : "Mark Ready"}
                        </button>
                        <button
                          className="kitchen-extend-button"
                          type="button"
                          disabled={
                            isBusy ||
                            Number(order.prepTimeMinutes || order.estimatedMinutes || 15) > 175
                          }
                          onClick={() => performAction(order, "extend")}
                        >
                          {isBusy ? "Updating…" : "+5 min"}
                        </button>
                      </>
                    )}
                    {status === "ready" && (
                      <button
                        className="admin-button kitchen-action-button"
                        type="button"
                        disabled={isBusy}
                        onClick={() => performAction(order, "served")}
                      >
                        {isBusy ? <><span className="kitchen-spinner" />Updating…</> : "Mark Served"}
                      </button>
                    )}
                    {["served", "cancelled"].includes(status) && (
                      <span className="kitchen-no-action">
                        {isBusy ? (
                          <><span className="kitchen-spinner" />Saving…</>
                        ) : (
                          "No action needed"
                        )}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default KitchenOrdersTable;
