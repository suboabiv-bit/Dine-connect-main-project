import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE_URL, apiFetch as fetch } from "../../config/api";

const currentMonth = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
};

const money = (amount) => `Rs. ${Number(amount || 0).toLocaleString("en-US")}`;

const formatDateTime = (value) =>
  new Intl.DateTimeFormat("en-LK", {
    timeZone: "Asia/Colombo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const monthLabel = (month) => {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-LK", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Colombo",
  }).format(new Date(Date.UTC(year, value - 1, 15)));
};

function SalesDetails() {
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [dailySales, setDailySales] = useState([]);
  const [monthlySales, setMonthlySales] = useState([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [month, setMonth] = useState(currentMonth);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);

  const refreshSales = useCallback(async () => {
    if (from && to && from > to) {
      setLoading(false);
      setError("");
      return;
    }
    const requestId = ++requestSequence.current;
    const orderParams = new URLSearchParams();
    if (from) orderParams.set("from", from);
    if (to) orderParams.set("to", to);

    try {
      const [summaryResponse, ordersResponse, dailyResponse, monthlyResponse] =
        await Promise.all([
          fetch(`${API_BASE_URL}/api/admin/sales/summary`, { credentials: "include" }),
          fetch(`${API_BASE_URL}/api/admin/sales/orders?${orderParams}`, { credentials: "include" }),
          fetch(`${API_BASE_URL}/api/admin/sales/daily?month=${encodeURIComponent(month)}`, { credentials: "include" }),
          fetch(`${API_BASE_URL}/api/admin/sales/monthly`, { credentials: "include" }),
        ]);
      const [summaryResult, ordersResult, dailyResult, monthlyResult] =
        await Promise.all([
          summaryResponse.json(),
          ordersResponse.json(),
          dailyResponse.json(),
          monthlyResponse.json(),
        ]);
      const failedResponse = [
        [summaryResponse, summaryResult],
        [ordersResponse, ordersResult],
        [dailyResponse, dailyResult],
        [monthlyResponse, monthlyResult],
      ].find(([response]) => !response.ok);

      if (failedResponse) {
        const [response, result] = failedResponse;
        if (response.status === 401) {
          throw new Error("Your admin session has expired or is missing. Please sign in again.");
        }
        if (response.status === 403) {
          throw new Error(result.message || "Your account does not have permission to view sales details.");
        }
        throw new Error(result.message || `Unable to load sales data (HTTP ${response.status}).`);
      }

      if (requestId !== requestSequence.current) return;
      setSummary(summaryResult);
      setOrders(ordersResult.orders || []);
      setDailySales(dailyResult.dailySales || []);
      setMonthlySales(monthlyResult.monthlySales || []);
      setError("");
    } catch (loadError) {
      if (requestId === requestSequence.current) {
        setError(loadError.message || "Unable to load sales data.");
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
      }
    }
  }, [from, month, to]);

  useEffect(() => {
    const initialRefreshTimer = window.setTimeout(refreshSales, 0);
    const eventSource = new EventSource(
      `${API_BASE_URL}/api/admin/sales/events`,
      { withCredentials: true }
    );
    const onSalesUpdated = () => refreshSales();
    eventSource.addEventListener("sales:updated", onSalesUpdated);
    const pollingTimer = window.setInterval(refreshSales, 10_000);

    return () => {
      eventSource.removeEventListener("sales:updated", onSalesUpdated);
      eventSource.close();
      window.clearInterval(pollingTimer);
      window.clearTimeout(initialRefreshTimer);
      requestSequence.current += 1;
    };
  }, [refreshSales]);

  const dateRangeInvalid = Boolean(from && to && from > to);
  const cards = [
    { label: "Today's total sales", value: money(summary?.todaySales) },
    { label: "This month's total sales", value: money(summary?.monthSales) },
    { label: "Confirmed orders today", value: summary?.todayOrders ?? "—" },
    { label: "Confirmed orders this month", value: summary?.monthOrders ?? "—" },
  ];

  return (
    <div className="sales-details">
      <div className="admin-summary-grid">
        {cards.map(({ label, value }, index) => (
          <article className="admin-summary-card" key={label}>
            <div className={`admin-summary-icon admin-summary-icon--${index}`}>
              <span aria-hidden="true">{index < 2 ? "Rs" : "#"}</span>
            </div>
            <span className="admin-summary-label">{label}</span>
            <strong className="admin-summary-count sales-summary-value">
              {loading ? "…" : value}
            </strong>
          </article>
        ))}
      </div>

      {error && <p className="admin-form-error" role="alert">{error}</p>}

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <p className="admin-eyebrow">SALES RECORD</p>
            <h2>Confirmed orders <span className="admin-heading-count">{orders.length}</span></h2>
          </div>
          <div className="sales-filters">
            <label>
              From
              <input aria-label="Orders from date" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              To
              <input aria-label="Orders to date" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
          </div>
        </div>

        {dateRangeInvalid && <p className="admin-form-error" role="alert">The start date must be on or before the end date.</p>}

        {loading ? (
          <p className="admin-demo-note" role="status">Loading confirmed orders…</p>
        ) : !orders.length ? (
          <div className="admin-empty-state">No confirmed orders match this date range.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-orders-table sales-orders-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Table number</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Date / time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order._id}>
                    <td><strong className="admin-order-number">#{order.orderNumber}</strong></td>
                    <td><span className="admin-table-cell">Table {order.tableNumber}</span></td>
                    <td>
                      <div className="admin-order-items">
                        {(order.items || []).map((item, index) => (
                          <span key={`${item.name}-${index}`}>
                            {item.name} × {item.quantity}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td><strong>{money(order.totalAmount)}</strong></td>
                    <td><span className="admin-time-cell">{formatDateTime(order.createdAt)}</span></td>
                    <td><span className={`admin-status admin-status--${order.status.toLowerCase()}`}>{order.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div><p className="admin-eyebrow">DAY BY DAY</p><h2>Daily sales breakdown</h2></div>
          <label className="sales-month-filter">
            Month
            <input aria-label="Sales month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </label>
        </div>
        {loading ? (
          <p className="admin-demo-note" role="status">Loading daily sales…</p>
        ) : (
          <>
            {!dailySales.some((day) => day.orders > 0) && (
              <div className="admin-empty-state">No confirmed sales for this month; daily totals are zero.</div>
            )}
            <div className="admin-table-scroll">
              <table className="admin-orders-table">
                <thead><tr><th>Date</th><th>Number of orders</th><th>Total sales</th></tr></thead>
                <tbody>
                  {dailySales.map((day) => (
                    <tr key={day.date}>
                      <td>{new Date(`${day.date}T00:00:00+05:30`).toLocaleDateString("en-LK", { timeZone: "Asia/Colombo", dateStyle: "medium" })}</td>
                      <td>{day.orders}</td>
                      <td><strong>{money(day.totalSales)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div><p className="admin-eyebrow">YEAR TO DATE</p><h2>Monthly sales breakdown</h2></div>
          <span className="admin-sync-label">Last 12 months</span>
        </div>
        {loading ? (
          <p className="admin-demo-note" role="status">Loading monthly sales…</p>
        ) : (
          <>
            {!monthlySales.some((entry) => entry.orders > 0) && (
              <div className="admin-empty-state">No confirmed sales in the last 12 months; totals are zero.</div>
            )}
            <div className="admin-table-scroll">
              <table className="admin-orders-table">
                <thead><tr><th>Month</th><th>Number of orders</th><th>Total sales</th></tr></thead>
                <tbody>
                  {monthlySales.map((entry) => (
                    <tr key={entry.month}>
                      <td>{monthLabel(entry.month)}</td>
                      <td>{entry.orders}</td>
                      <td><strong>{money(entry.totalSales)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default SalesDetails;
