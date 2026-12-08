import { useEffect, useRef, useState } from "react";
import "./managementAdmin.css";
import "./kitchenDashboard.css";
import { CATEGORIES, DEFAULT_ITEMS } from "../thirdpage/menu.js";
import { API_BASE_URL, apiFetch as fetch } from "../../config/api";

const steps = ["received", "preparing", "ready", "served"];
const nextLabel = { received: "Confirm", preparing: "Mark ready", ready: "Mark served" };
const STATUS_LABELS = {
  received: "Order Received",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  "pending-confirmation": "Awaiting admin",
  cancelled: "Cancelled",
};

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "orders", label: "Orders", icon: "orders" },
  { id: "status", label: "Order Status", icon: "clock" },
  { id: "menu", label: "Menu", icon: "menu" },
  { id: "support", label: "Support", icon: "specials" },
];

const PAGE_SUBTITLES = {
  overview: "Today's orders and sales at a glance.",
  orders: "Move every order from kitchen to table.",
  status: "See where each order is right now.",
  menu: "Dishes available in your restaurant.",
  support: "Reach the DineConnect team if something is wrong.",
};

const rupees = (amount) => `Rs. ${Number(amount || 0).toLocaleString("en-US")}`;

const formatCustomizationSnapshot = (item) =>
  (item.customizations || [])
    .filter((customization) =>
      !["quantity", "specialInstructions"].includes(customization.optionId)
    )
    .map((customization) => {
      const selectedValues = (customization.values || [])
        .map((value) => value.label)
        .filter(Boolean);
      const value = selectedValues.length
        ? selectedValues.join(", ")
        : Array.isArray(customization.value)
          ? customization.value.join(", ")
          : String(customization.value || "").trim();

      return value ? `${customization.label}: ${value}` : "";
    })
    .filter(Boolean)
    .join(" · ");

const itemTotal = (item) => {
  const extras = (item.addOns || []).reduce((total, addOn) => total + Number(addOn.price || 0), 0);
  return (Number(item.price || 0) + extras) * Number(item.quantity || 1);
};

const orderTotal = (order) =>
  Number(order.totalAmount) || (order.items || []).reduce((total, item) => total + itemTotal(item), 0);

const orderDate = (order) => order.createdAt || order.orderDate;

const isToday = (value) => (value ? new Date(value).toDateString() === new Date().toDateString() : true);

const orderTime = (order) => {
  const value = orderDate(order);
  return value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
};

function Icon({ name, size = 20 }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    orders: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
    menu: <><path d="M4 5h16M4 12h16M4 19h16" /><path d="M7 5v14" /></>,
    specials: <><path d="m12 3 2.4 5.2 5.7.7-4.2 4 .9 5.7-4.8-2.8-5.1 2.8 1.1-5.7-4.2-4 5.7-.7L12 3Z" /></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    plate: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><path d="M2 12h2m16 0h2" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    plus: <><path d="M12 5v14m-7-7h14" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  };
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.overview}
    </svg>
  );
}

// Resize an uploaded photo in the browser so it stays small enough to store.
const MAX_IMAGE_SIDE = 900;
function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      reject(new Error("Please choose a PNG, JPEG or WebP image."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Could not read the image."));
      image.onload = () => {
        const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function AddFoodModal({ onClose, onSave }) {
  const [draft, setDraft] = useState({
    name: "",
    category: CATEGORIES[0] ?? "",
    price: "",
    description: "",
    img: "",
    emoji: "🍽️",
  });
  const [error, setError] = useState("");

  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setError("");
      setDraft((current) => ({ ...current, img: dataUrl, imageChanged: true }));
    } catch (imageError) {
      setError(imageError.message);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!draft.name.trim() || Number(draft.price) <= 0) {
      setError("Enter a food name and a price greater than zero.");
      return;
    }
    onSave({ ...draft, name: draft.name.trim(), price: Number(draft.price) });
  };

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="add-food-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">NEW MENU ITEM</p>
            <h2 id="add-food-title">Add food</h2>
          </div>
          <button className="admin-icon-button" type="button" aria-label="Close dialog" onClick={onClose}><Icon name="close" /></button>
        </div>
        <form className="admin-food-form" onSubmit={submit}>
          <label>Food name<input value={draft.name} onChange={(event) => update("name", event.target.value)} required /></label>
          <label>Category<select value={draft.category} onChange={(event) => update("category", event.target.value)}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label>Price (Rs.)<input type="number" min="1" value={draft.price} onChange={(event) => update("price", event.target.value)} required /></label>
          <div className="admin-form-wide">
            <span>Food photo</span>
            {draft.img && <img src={draft.img} alt="Food preview" style={{ display: "block", width: 140, height: 100, objectFit: "cover", borderRadius: 10, margin: "8px 0" }} />}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} />
            {draft.img && <button type="button" className="admin-button admin-button--light admin-button--compact" style={{ marginTop: 8 }} onClick={() => setDraft((current) => ({ ...current, img: "", imageChanged: true }))}>Remove photo</button>}
          </div>
          <label className="admin-form-wide">Description<textarea rows="3" value={draft.description} onChange={(event) => update("description", event.target.value)} /></label>
          {error && <p className="admin-form-error" role="alert">{error}</p>}
          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="admin-button">Add food</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function StatusBadge({ status }) {
  const cssName = status === "received" || status === "pending-confirmation" ? "new" : status;
  return <span className={`admin-status admin-status--${cssName}`}>{STATUS_LABELS[status] ?? status}</span>;
}

function OrdersTable({ orders, onAdvance, onConfirm, confirmingOrderId, estimatedMinutesByOrder, onEstimateChange, emptyText = "No orders to show." }) {
  if (!orders.length) return <div className="admin-empty-state">{emptyText}</div>;
  return (
    <div className="admin-table-scroll">
      <table className="admin-orders-table">
        <thead>
          <tr><th>Order</th><th>Table</th><th>Food items</th><th>Qty</th><th>Time</th><th>Total</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order._id}>
              <td><strong className="admin-order-number">#{order.orderNumber}</strong></td>
              <td><span className="admin-table-cell">Table {order.tableNumber}</span></td>
              <td>
                <div className="admin-order-items">
                  {order.items.map((item, index) => (
                    <span key={`${order._id}-${index}`}>
                      {item.name} × {item.quantity}
                      {item.removedIngredients?.length > 0 && ` · No ${item.removedIngredients.join(", ")}`}
                      {item.drink && ` · ${item.drink}`}
                      {item.specialInstructions && ` · ${item.specialInstructions}`}
                      {formatCustomizationSnapshot(item) && ` · ${formatCustomizationSnapshot(item)}`}
                    </span>
                  ))}
                </div>
              </td>
              <td>{order.items.reduce((total, item) => total + Number(item.quantity || 1), 0)}</td>
              <td><span className="admin-time-cell"><Icon name="clock" size={15} />{orderTime(order) || "—"}</span></td>
              <td>{rupees(orderTotal(order))}</td>
              <td><StatusBadge status={order.status} /></td>
              <td>
                {order.status === "received" && confirmingOrderId === order._id ? (
                  <>
                    <select
                      className="admin-status-select"
                      value={estimatedMinutesByOrder[order._id] ?? 15}
                      aria-label={`Estimated preparation time for order ${order.orderNumber}`}
                      onChange={(event) => onEstimateChange(order._id, Number(event.target.value))}
                    >
                      {[10, 15, 20, 30, 45].map((minutes) => (
                        <option key={minutes} value={minutes}>{minutes} min</option>
                      ))}
                    </select>
                    <button className="admin-button admin-button--compact" type="button" onClick={() => onConfirm(order, estimatedMinutesByOrder[order._id] ?? 15)}>Confirm</button>
                  </>
                ) : nextLabel[order.status]
                  ? <button className="admin-button admin-button--compact" type="button" onClick={() => order.status === "received" ? onConfirm(order) : onAdvance(order)}>{nextLabel[order.status]}</button>
                  : <span className="admin-muted-text">Done</span>}
                {order.status === "preparing" && (
                  <button
                    className="admin-button admin-button--compact"
                    type="button"
                    disabled={(order.estimatedMinutes ?? 15) >= 180}
                    onClick={() => onAdvance(order, Math.min(180, (order.estimatedMinutes ?? 15) + 5))}
                  >
                    Add 5 min
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function KitchenDashboard({ user, onLogout, menuItems = [], onUpdateItem, onAddItem }) {
  const [page, setPage] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [confirmingOrderId, setConfirmingOrderId] = useState("");
  const [estimatedMinutesByOrder, setEstimatedMinutesByOrder] = useState({});
  const [error, setError] = useState("");
  const [support, setSupport] = useState({ subject: "", description: "" });
  const [notice, setNotice] = useState("");
  const [newOrderNotice, setNewOrderNotice] = useState("");
  const [demoMenu, setDemoMenu] = useState(DEFAULT_ITEMS);
  const [addingFood, setAddingFood] = useState(false);
  const seenOrderIds = useRef(new Set());
  const hasLoadedOrders = useRef(false);

  const loadOrders = async () => {
    const response = await fetch(`${API_BASE_URL}/api/kitchen/orders`, { credentials: "include" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Unable to load restaurant orders.");
    const nextOrders = result.orders || [];
    if (hasLoadedOrders.current) {
      const newOrder = nextOrders.find(
        (order) => order.status === "received" && !seenOrderIds.current.has(String(order._id))
      );
      if (newOrder) {
        setNewOrderNotice(`New order #${newOrder.orderNumber} from Table ${newOrder.tableNumber}`);
        window.setTimeout(() => setNewOrderNotice(""), 3500);
      }
      if (newOrder && window.AudioContext) {
        const audio = new window.AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.08, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.2);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.2);
        oscillator.onended = () => audio.close();
      }
    }
    seenOrderIds.current = new Set(nextOrders.map((order) => String(order._id)));
    hasLoadedOrders.current = true;
    setOrders(nextOrders);
  };

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      loadOrders().catch((loadError) => setError(loadError.message));
    }, 0);
    const timer = setInterval(() => {
      loadOrders().catch((loadError) => setError(loadError.message));
    }, 5000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, []);

  const advance = async (order, estimatedMinutes) => {
    setError("");
    const status = steps[steps.indexOf(order.status) + 1];
    const response = await fetch(`${API_BASE_URL}/api/kitchen/orders/${order._id}/status`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: estimatedMinutes !== undefined ? "preparing" : status,
        ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.message || "Unable to update order status.");
      return;
    }
    await loadOrders();
  };

  const confirmOrder = (order, estimatedMinutes) => {
    if (order.status !== "received") return;
    if (confirmingOrderId !== order._id) {
      setConfirmingOrderId(order._id);
      return;
    }
    advance(order, estimatedMinutes);
    setConfirmingOrderId("");
  };

  const changeEstimate = (orderId, minutes) => {
    setEstimatedMinutesByOrder((current) => ({ ...current, [orderId]: minutes }));
  };

  const submitSupport = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/support`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(support),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to send support request.");
      setSupport({ subject: "", description: "" });
      setNotice("Support request sent to DineConnect.");
    } catch (supportError) {
      setError(supportError.message || "Unable to connect to DineConnect support.");
    }
  };

  const selectPage = (nextPage) => {
    setPage(nextPage);
    setMobileNavOpen(false);
  };

  // ---- Numbers ----
  // Only orders the admin has confirmed (received → served) count in the kitchen.
  const todayOrders = orders.filter((order) => steps.includes(order.status) && isToday(orderDate(order)));
  const liveOrders = orders.filter((order) => ["received", "preparing", "ready"].includes(order.status));
  const totalSales = todayOrders.reduce((total, order) => total + orderTotal(order), 0);
  const servedToday = todayOrders.filter((order) => order.status === "served").length;

  const soldMap = new Map();
  todayOrders.forEach((order) => {
    (order.items || []).forEach((item) => {
      const current = soldMap.get(item.name) || { name: item.name, quantity: 0, amount: 0 };
      current.quantity += Number(item.quantity || 1);
      current.amount += itemTotal(item);
      soldMap.set(item.name, current);
    });
  });
  const itemsSold = [...soldMap.values()].sort((a, b) => b.quantity - a.quantity);

  const summary = [
    { label: "Orders Today", count: todayOrders.length, icon: "orders" },
    { label: "Total Sales", count: rupees(totalSales), icon: "specials" },
    { label: "In Kitchen", count: liveOrders.length, icon: "clock" },
    { label: "Served Today", count: servedToday, icon: "check" },
  ];

  const foods = menuItems.length ? menuItems : demoMenu;

  const saveFood = (food) => {
    const newFood = { ...food, id: Date.now(), available: true };
    if (menuItems.length && onAddItem) onAddItem(newFood);
    else setDemoMenu((current) => [...current, newFood]);
    setAddingFood(false);
  };

  const toggleAvailability = (food) => {
    if (menuItems.length && onUpdateItem) onUpdateItem(food.id, { available: food.available === false });
    else setDemoMenu((current) => current.map((item) => item.id === food.id ? { ...item, available: item.available === false } : item));
  };

  return (
    <div className="admin-dashboard">
      <header className="admin-topbar">
        <button className="admin-mobile-menu" type="button" aria-label="Open navigation" onClick={() => setMobileNavOpen((open) => !open)}>
          <span /><span /><span />
        </button>
        <span className="admin-topbar-label">Kitchen · DineConnect</span>
        <div className="admin-topbar-actions">
          <div className="admin-profile">
            <span className="admin-avatar">{(user?.fullName || "K").charAt(0).toUpperCase()}</span>
            <span className="admin-profile-copy"><strong>{user?.fullName || "Kitchen"}</strong><small>Kitchen staff</small></span>
          </div>
          <button className="admin-logout" type="button" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <div className="admin-layout">
        {mobileNavOpen && <button className="admin-nav-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
        <aside className={`admin-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
          <div className="admin-sidebar-heading"><span>KITCHEN</span><span className="admin-live-indicator">OPEN</span></div>
          <nav className="admin-sidebar-nav" aria-label="Kitchen navigation">
            {NAV_ITEMS.map((item) => (
              <button key={item.id} type="button" className={`admin-nav-link ${page === item.id ? "is-active" : ""}`} onClick={() => selectPage(item.id)}>
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
                {item.id === "orders" && liveOrders.length > 0 && <span className="admin-nav-count">{liveOrders.length}</span>}
              </button>
            ))}
          </nav>
          <div className="admin-sidebar-footer">
            <span className="admin-sidebar-footer-icon"><Icon name="plate" size={18} /></span>
            <div><strong>Fresh food, on time.</strong><span>Keep every order moving.</span></div>
          </div>
        </aside>

        <main className="admin-main">
          <div className="admin-content">
            <div className="admin-page-heading">
              <div>
                <p className="admin-eyebrow">RESTAURANT KITCHEN</p>
                <h1>{NAV_ITEMS.find((item) => item.id === page)?.label}</h1>
                <p className="admin-page-subtitle">{PAGE_SUBTITLES[page]}</p>
              </div>
              <div className="admin-date-chip"><span className="admin-date-dot" />Updated every 5s</div>
            </div>
            {error && <p className="admin-form-error" role="alert">{error}</p>}
            {newOrderNotice && <p className="kitchen-notice" role="status">{newOrderNotice}</p>}

            {page === "overview" && (
              <section className="admin-page-section">
                <div className="admin-summary-grid">
                  {summary.map((card, index) => (
                    <article className="admin-summary-card" key={card.label}>
                      <div className={`admin-summary-icon admin-summary-icon--${index}`}><Icon name={card.icon} size={21} /></div>
                      <span className="admin-summary-label">{card.label}</span>
                      <strong className="admin-summary-count">{card.count}</strong>
                    </article>
                  ))}
                </div>
                <section className="admin-panel">
                  <div className="admin-panel-heading">
                    <div><p className="admin-eyebrow">KITCHEN FLOOR</p><h2>Recent live orders</h2></div>
                    <button className="admin-text-button" type="button" onClick={() => selectPage("orders")}>All orders <Icon name="arrow" size={16} /></button>
                  </div>
                  <OrdersTable orders={liveOrders.slice(0, 4)} onAdvance={advance} onConfirm={confirmOrder} confirmingOrderId={confirmingOrderId} estimatedMinutesByOrder={estimatedMinutesByOrder} onEstimateChange={changeEstimate} emptyText="No orders received." />
                </section>
                <section className="admin-panel">
                  <div className="admin-panel-heading">
                    <div><p className="admin-eyebrow">TODAY</p><h2>Items sold today <span className="admin-heading-count">{itemsSold.length}</span></h2></div>
                  </div>
                  {itemsSold.length === 0 ? (
                    <div className="admin-empty-state">No items sold yet today.</div>
                  ) : (
                    <div className="admin-table-scroll">
                      <table className="admin-orders-table">
                        <thead><tr><th>Item</th><th>Qty</th><th>Sales</th></tr></thead>
                        <tbody>
                          {itemsSold.map((item) => (
                            <tr key={item.name}><td>{item.name}</td><td>{item.quantity}</td><td>{rupees(item.amount)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </section>
            )}

            {page === "orders" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">IN PROGRESS</p><h2>Live orders <span className="admin-heading-count">{liveOrders.length}</span></h2></div>
                </div>
                <OrdersTable orders={liveOrders} onAdvance={advance} onConfirm={confirmOrder} confirmingOrderId={confirmingOrderId} estimatedMinutesByOrder={estimatedMinutesByOrder} onEstimateChange={changeEstimate} emptyText="No orders received." />
              </section>
            )}

            {page === "status" && (
              <section className="kitchen-board">
                {steps.map((step) => {
                  const columnOrders = orders.filter((order) => order.status === step);
                  return (
                    <div className="kitchen-column" key={step}>
                      <div className="kitchen-column-head">
                        <StatusBadge status={step} />
                        <span className="admin-heading-count">{columnOrders.length}</span>
                      </div>
                      {columnOrders.length === 0 && <p className="kitchen-column-empty">No orders</p>}
                      {columnOrders.map((order) => (
                        <article className="kitchen-ticket" key={order._id}>
                          <strong>#{order.orderNumber} · Table {order.tableNumber}</strong>
                          {orderTime(order) && <small>{orderTime(order)}</small>}
                          {order.items.map((item, index) => (
                            <p key={`${order._id}-${index}`}>
                              {item.name} × {item.quantity}
                              {item.removedIngredients?.length > 0 && ` · No ${item.removedIngredients.join(", ")}`}
                              {item.drink && ` · ${item.drink}`}
                              {item.specialInstructions && ` · ${item.specialInstructions}`}
                              {formatCustomizationSnapshot(item) && ` · ${formatCustomizationSnapshot(item)}`}
                            </p>
                          ))}
                          {order.status === "received" && confirmingOrderId === order._id ? (
                            <>
                              <select
                                className="admin-status-select"
                                value={estimatedMinutesByOrder[order._id] ?? 15}
                                aria-label={`Estimated preparation time for order ${order.orderNumber}`}
                                onChange={(event) => changeEstimate(order._id, Number(event.target.value))}
                              >
                                {[10, 15, 20, 30, 45].map((minutes) => (
                                  <option key={minutes} value={minutes}>{minutes} min</option>
                                ))}
                              </select>
                              <button className="admin-button admin-button--compact" type="button" onClick={() => confirmOrder(order, estimatedMinutesByOrder[order._id] ?? 15)}>Confirm</button>
                            </>
                          ) : nextLabel[order.status] ? (
                            <button className="admin-button admin-button--compact" type="button" onClick={() => order.status === "received" ? confirmOrder(order) : advance(order)}>{nextLabel[order.status]}</button>
                          ) : null}
                          {order.status === "preparing" && (
                            <button
                              className="admin-button admin-button--compact"
                              type="button"
                              disabled={(order.estimatedMinutes ?? 15) >= 180}
                              onClick={() => advance(order, Math.min(180, (order.estimatedMinutes ?? 15) + 5))}
                            >
                              Add 5 min
                            </button>
                          )}
                        </article>
                      ))}
                    </div>
                  );
                })}
              </section>
            )}

            {page === "menu" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">YOUR KITCHEN, YOUR MENU</p><h2>Menu items <span className="admin-heading-count">{foods.length}</span></h2></div>
                  <button className="admin-button" type="button" onClick={() => setAddingFood(true)}><Icon name="plus" size={17} /> Add food</button>
                </div>
                <div className="admin-menu-grid">
                  {foods.map((food) => (
                    <article className={`admin-food-card ${food.available === false ? "is-unavailable" : ""}`} key={food.id}>
                      <div className="admin-food-image-wrap">
                        {food.img ? <img src={food.img} alt={food.name} className="admin-food-image" /> : <span className="admin-food-placeholder">{food.emoji ?? "🍽️"}</span>}
                        <span className={`admin-availability ${food.available === false ? "" : "is-available"}`}><span />{food.available === false ? "Unavailable" : "Available"}</span>
                      </div>
                      <div className="admin-food-details">
                        <div className="admin-food-title-row"><span className="admin-food-category">{food.category}</span><strong>{rupees(food.price)}</strong></div>
                        <h3>{food.name}</h3>
                        <p>{food.description || "Prepared fresh to order."}</p>
                        {(
                          <div className="admin-food-actions">
                            <span className="admin-muted-text">Available</span>
                            <button className={`admin-availability-toggle ${food.available === false ? "" : "is-on"}`} type="button" role="switch" aria-checked={food.available !== false} aria-label={`Toggle availability: ${food.name}`} onClick={() => toggleAvailability(food)} style={{ marginLeft: "auto" }}><span /></button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {page === "support" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">NEED HELP?</p><h2>Contact DineConnect support</h2></div>
                </div>
                {notice && <p className="kitchen-notice" role="status">{notice}</p>}
                <form className="admin-food-form" onSubmit={submitSupport}>
                  <label className="admin-form-wide">Subject
                    <input value={support.subject} onChange={(event) => setSupport({ ...support, subject: event.target.value })} maxLength={160} required />
                  </label>
                  <label className="admin-form-wide">Describe the issue
                    <textarea rows="5" value={support.description} onChange={(event) => setSupport({ ...support, description: event.target.value })} maxLength={3000} required />
                  </label>
                  <div className="admin-modal-actions">
                    <button className="admin-button" type="submit">Send support request</button>
                  </div>
                </form>
              </section>
            )}
          </div>
        </main>
      </div>
      {addingFood && <AddFoodModal onClose={() => setAddingFood(false)} onSave={saveFood} />}
    </div>
  );
}

export default KitchenDashboard;