
import { useEffect, useRef, useState } from "react";
import "./managementAdmin.css";
import { CATEGORIES, DEFAULT_ITEMS } from "../thirdpage/menu.js";
import { API_BASE_URL, apiFetch as fetch } from "../../config/api";

const MENU_CATEGORIES = [
  "Burgers",
  "Sandwiches",
  "Kottu",
  "Rice & Curry",
  "Lamprais",
  "Fried Rice",
  "Biryani",
  "String Hoppers",
  "Hoppers",
  "Pittu",
  "Dosa",
  "Noodles",
  "Pasta",
  "Chinese",
  "Seafood",
  "Starters",
  "Short eats",
  "Desserts",
  "Beverages",
  "Pizza",
  "Sides",
  "Drinks",
  "Combos",
  "Chef Specials",
  "Happy Hour",
  "Other",
];

const ORDER_STATUSES = ["Pending Confirmation", "Confirmed", "Preparing", "Ready", "Completed", "Cancelled"];

const STAFF_STATUSES = ["Active", "On leave", "Resigned", "Inactive"];

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "orders", label: "Live Orders", icon: "orders" },
  { id: "menu", label: "Menu Management", icon: "menu" },
  { id: "specials", label: "Today's Specials", icon: "specials" },
  { id: "tables", label: "Table Management", icon: "tables" },
  { id: "history", label: "Order History", icon: "history" },
  { id: "sales", label: "Sales Details", icon: "sales" },
  { id: "staff", label: "Staff Details", icon: "staff" },
];

const getStatus = (order) => {
  if (typeof order.status === "string") {
    const status = order.status.toLowerCase();
    if (["received", "pending", "new", "order received"].includes(status)) return "Pending Confirmation";
    if (status === "pending confirmation") return "Pending Confirmation";
    if (status === "served") return "Completed";
    return ORDER_STATUSES.find((item) => item.toLowerCase() === status) ?? "Pending Confirmation";
  }
  return ["Pending Confirmation", "Preparing", "Ready", "Completed", "Cancelled"][
    Math.max(0, Math.min(order.step ?? 0, 4))
  ];
};

const normalizeOrder = (order) => {
  const lineItems = Array.isArray(order.items)
    ? order.items
    : [`${order.name ?? "Restaurant order"} × ${order.qty ?? 1}`];

  const itemLabels = Array.isArray(order.items)
    ? order.items.map((item) => `${item.name} × ${item.quantity}`)
    : lineItems;

  const createdAt = order.createdAt || order.orderDate || new Date();

  return {
    id: order.id ?? order._id ?? order.orderNumber,
    number: order.number ?? order.orderNumber ?? order._id?.slice(-5) ?? "—",
    table: order.table ?? order.tableNumber ?? "—",
    items: itemLabels,
    lineItems: Array.isArray(order.items) ? lineItems : [],
    quantity: Array.isArray(order.items)
      ? order.items.reduce((total, item) => total + (item.quantity ?? 1), 0)
      : order.qty ?? 1,
    restaurantName: order.restaurantName || "",
    totalAmount: Number(order.totalAmount ?? order.price ?? 0),
    estimatedMinutes: order.estimatedMinutes ?? null,
    estimatedReadyAt: order.estimatedReadyAt ?? null,
    confirmedAt: order.confirmedAt ?? null,
    readyAt: order.readyAt ?? null,
    servedAt: order.servedAt ?? null,
    cancelledAt: order.cancelledAt ?? null,
    billId: order.billId,
    date: order.date ?? new Date(createdAt).toLocaleDateString(),
    time: order.time ?? new Date(createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    status: getStatus(order),
  };
};

function Icon({ name, size = 20 }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    orders: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
    menu: <><path d="M4 5h16M4 12h16M4 19h16" /><path d="M7 5v14" /></>,
    specials: <><path d="m12 3 2.4 5.2 5.7.7-4.2 4 .9 5.7-4.8-2.8-5.1 2.8 1.1-5.7-4.2-4 5.7-.7L12 3Z" /></>,
    tables: <><rect x="3" y="4" width="18" height="8" rx="2" /><path d="M5 12v8m14-8v8M3 16h18" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5m4-1v5l3 2" /></>,
    staff: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    plate: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><path d="M2 12h2m16 0h2" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    plus: <><path d="M12 5v14m-7-7h14" /></>,
    trash: <><path d="M4 7h16m-10 4v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
  };

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.overview}
    </svg>
  );
}

function StatusBadge({ status }) {
  return (
    <span className={`admin-status admin-status--${status.toLowerCase().replace(/\s+/g, "-")}`}>
      {status}
    </span>
  );
}

// Resize an uploaded photo in the browser so it is small enough to store in MongoDB Atlas.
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

function FoodEditor({ item, onClose, onSave }) {
  const [draft, setDraft] = useState(item ?? {
    name: "",
    category: CATEGORIES[0] ?? "",
    price: "",
    description: "",
    img: "",
    emoji: "🍽️",
    available: true,
    customizationEnabled: true,
  });

  const [error, setError] = useState("");

  const update = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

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
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="food-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">{item ? "MENU ITEM" : "NEW MENU ITEM"}</p>
            <h2 id="food-editor-title">{item ? "Edit food" : "Add food"}</h2>
          </div>
          <button className="admin-icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <form className="admin-food-form" onSubmit={submit}>
          <label>
            Food name
            <input value={draft.name} onChange={(event) => update("name", event.target.value)} required />
          </label>

          <label>
            Category
            <select value={draft.category} onChange={(event) => update("category", event.target.value)}>
              {MENU_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>

          <label>
            <input
              type="checkbox"
              checked={draft.customizationEnabled !== false}
              onChange={(event) => update("customizationEnabled", event.target.checked)}
            />
            Enable customization
          </label>

          <label>
            Price (Rs.)
            <input type="number" min="1" value={draft.price} onChange={(event) => update("price", event.target.value)} required />
          </label>

          <div className="admin-form-wide">
            <span>Food photo</span>
            {draft.img && (
              <img
                src={draft.img}
                alt="Food preview"
                style={{ display: "block", width: 140, height: 100, objectFit: "cover", borderRadius: 10, margin: "8px 0" }}
              />
            )}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} />
            {draft.img && (
              <button
                type="button"
                className="admin-button admin-button--light admin-button--compact"
                style={{ marginTop: 8 }}
                onClick={() => setDraft((current) => ({ ...current, img: "", imageChanged: true }))}
              >
                Remove photo
              </button>
            )}
          </div>

          <label className="admin-form-wide">
            Description
            <textarea rows="3" value={draft.description ?? ""} onChange={(event) => update("description", event.target.value)} />
          </label>

          {error && <p className="admin-form-error" role="alert">{error}</p>}

          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="admin-button">{item ? "Save changes" : "Add food"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

// STAFF ADD / EDIT FORM
function StaffEditor({ staff, onClose, onSave }) {
  const [draft, setDraft] = useState({
    staffId: staff?.staffId || "",
    name: staff?.name || "",
    position: staff?.position || "",
    joinDate: staff?.joinDate ? String(staff.joinDate).slice(0, 10) : "",
    monthlySalary: staff?.monthlySalary ?? "",
    contact: staff?.contact || "",
    status: staff?.status || "Active",
    leaveStartDate: staff?.leaveStartDate ? String(staff.leaveStartDate).slice(0, 10) : "",
    returnDate: staff?.returnDate ? String(staff.returnDate).slice(0, 10) : "",
    resignationDate: staff?.resignationDate ? String(staff.resignationDate).slice(0, 10) : "",
  });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (!draft.name.trim() || !draft.position.trim() || !draft.joinDate || !draft.contact.trim()) {
      setError("Please fill in all required staff details.");
      return;
    }

    if (Number(draft.monthlySalary) < 0 || draft.monthlySalary === "") {
      setError("Please enter a valid monthly salary.");
      return;
    }

    if (draft.status === "On leave" && (!draft.leaveStartDate || !draft.returnDate)) {
      setError("Please enter the leave start date and return date.");
      return;
    }

    if (draft.status === "Resigned" && !draft.resignationDate) {
      setError("Please enter the resignation date.");
      return;
    }

    if (draft.status === "On leave" && draft.returnDate < draft.leaveStartDate) {
      setError("Return date cannot be earlier than leave start date.");
      return;
    }

    setSaving(true);

    try {
      await onSave({
        ...draft,
        staffId: draft.staffId.trim(),
        name: draft.name.trim(),
        position: draft.position.trim(),
        monthlySalary: Number(draft.monthlySalary),
        contact: draft.contact.trim(),
        leaveStartDate: draft.status === "On leave" ? draft.leaveStartDate : null,
        returnDate: draft.status === "On leave" ? draft.returnDate : null,
        resignationDate: draft.status === "Resigned" ? draft.resignationDate : null,
      });
    } catch (saveError) {
      setError(saveError.message || "Unable to save staff details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="staff-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">{staff ? "STAFF DETAILS" : "NEW STAFF MEMBER"}</p>
            <h2 id="staff-editor-title">{staff ? "Edit staff" : "Add staff"}</h2>
          </div>
          <button className="admin-icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <form className="admin-food-form" onSubmit={submit}>
          <label>
            Staff ID
            <input
              value={draft.staffId}
              onChange={(event) => update("staffId", event.target.value)}
              placeholder="Leave blank to auto-generate"
            />
          </label>

          <label>
            Staff name
            <input value={draft.name} onChange={(event) => update("name", event.target.value)} required />
          </label>

          <label>
            Position
            <input value={draft.position} onChange={(event) => update("position", event.target.value)} placeholder="e.g. Waiter, Chef" required />
          </label>

          <label>
            Join date
            <input type="date" value={draft.joinDate} onChange={(event) => update("joinDate", event.target.value)} required />
          </label>

          <label>
            Monthly salary (Rs.)
            <input type="number" min="0" value={draft.monthlySalary} onChange={(event) => update("monthlySalary", event.target.value)} required />
          </label>

          <label>
            Contact number
            <input type="tel" value={draft.contact} onChange={(event) => update("contact", event.target.value)} required />
          </label>

          <label className="admin-form-wide">
            Employment status
            <select value={draft.status} onChange={(event) => update("status", event.target.value)}>
              {STAFF_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>

          {draft.status === "On leave" && (
            <>
              <label>
                Leave start date
                <input type="date" value={draft.leaveStartDate} onChange={(event) => update("leaveStartDate", event.target.value)} required />
              </label>

              <label>
                Return date
                <input type="date" value={draft.returnDate} onChange={(event) => update("returnDate", event.target.value)} required />
              </label>
            </>
          )}

          {draft.status === "Resigned" && (
            <label className="admin-form-wide">
              Resignation date
              <input type="date" value={draft.resignationDate} onChange={(event) => update("resignationDate", event.target.value)} required />
            </label>
          )}

          {error && <p className="admin-form-error" role="alert">{error}</p>}

          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button--light" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="admin-button" disabled={saving}>
              {saving ? "Saving..." : staff ? "Save changes" : "Add staff"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ManagementPage({
  menuItems = [],
  onUpdateItem,
  onDeleteItem,
  onAddItem,
  onLogout,
}) {
  const [page, setPage] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [newOrderNotice, setNewOrderNotice] = useState("");
  const seenLiveOrderIds = useRef(new Set());
  const hasLoadedLiveOrders = useRef(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedBill, setSelectedBill] = useState(null);
  const [billLoading, setBillLoading] = useState(false);
  const [billError, setBillError] = useState("");
  const [editingFood, setEditingFood] = useState(undefined);
  const [editingStaff, setEditingStaff] = useState(undefined);
  const [demoMenu, setDemoMenu] = useState(DEFAULT_ITEMS);
  const [apiOrders, setApiOrders] = useState([]);
  const [apiHistoryOrders, setApiHistoryOrders] = useState([]);
  const [estimatedMinutesByOrder, setEstimatedMinutesByOrder] = useState({});
  const [apiTables, setApiTables] = useState([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [adminDataError, setAdminDataError] = useState("");
  const [actionError, setActionError] = useState("");
  const [specialIds, setSpecialIds] = useState([1, 3, 5]);

  // STAFF STATES
  const [staff, setStaff] = useState([]);
  const [staffLoaded, setStaffLoaded] = useState(false);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState("");

  useEffect(() => {
    let active = true;

    const refreshAdminData = async () => {
      const [ordersResult, historyResult, tablesResult] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/api/admin/orders`, { credentials: "include" }).then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Unable to load admin orders.");
          return Array.isArray(result) ? result : result.orders || [];
        }),

        fetch(`${API_BASE_URL}/api/orders/history`, { credentials: "include" }).then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Unable to load order history.");
          return Array.isArray(result) ? result : result.orders || [];
        }),

        fetch(`${API_BASE_URL}/api/admin/tables`, { credentials: "include" }).then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Unable to load table status.");
          return result.tables || [];
        }),
      ]);

      if (!active) return;

      if (ordersResult.status === "fulfilled") {
        const nextOrders = ordersResult.value;
        if (hasLoadedLiveOrders.current) {
          const newOrder = nextOrders.find(
            (order) => !seenLiveOrderIds.current.has(String(order._id))
          );
          if (newOrder) {
            setNewOrderNotice(`New order #${newOrder.orderNumber} from Table ${newOrder.tableNumber}`);
            setNotificationsOpen(true);
            window.setTimeout(() => {
              setNewOrderNotice("");
              setNotificationsOpen(false);
            }, 3500);
            if (window.AudioContext) {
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
        }
        seenLiveOrderIds.current = new Set(nextOrders.map((order) => String(order._id)));
        hasLoadedLiveOrders.current = true;
        setApiOrders(nextOrders);
        setOrdersLoaded(true);
      }

      if (historyResult.status === "fulfilled") {
        setApiHistoryOrders(historyResult.value);
        setOrdersLoaded(true);
      }

      if (tablesResult.status === "fulfilled") {
        setApiTables(tablesResult.value);
        setTablesLoaded(true);
      }

      const errors = [ordersResult, historyResult, tablesResult]
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason?.message)
        .filter(Boolean);

      setAdminDataError([...new Set(errors)].join(" "));
    };

    refreshAdminData();

    const timer = window.setInterval(refreshAdminData, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const orderSource = ordersLoaded ? [...apiOrders, ...apiHistoryOrders] : [];
  const normalizedOrders = orderSource.map(normalizeOrder);
  const foods = menuItems.length ? menuItems : demoMenu;
  const allMenuItems = foods.length ? foods : DEFAULT_ITEMS;

  const liveOrders = normalizedOrders.filter((order) => !["Served", "Completed", "Cancelled"].includes(order.status));
  const historyOrders = normalizedOrders.filter((order) => ["Served", "Completed", "Cancelled"].includes(order.status));

  const summary = [
    { label: "New Orders", count: normalizedOrders.filter((order) => order.status === "Pending Confirmation").length, icon: "orders" },
    { label: "Preparing", count: normalizedOrders.filter((order) => order.status === "Preparing").length, icon: "clock" },
    { label: "Ready to Serve", count: normalizedOrders.filter((order) => order.status === "Ready").length, icon: "plate" },
    { label: "Completed Today", count: normalizedOrders.filter((order) => order.status === "Completed").length, icon: "check" },
  ];

  const tables = tablesLoaded
    ? apiTables.map((table) => ({ ...table, number: table.tableNumber }))
    : [];

  const selectPage = (nextPage) => {
    setPage(nextPage);
    setMobileNavOpen(false);
  };

  // LOAD STAFF FROM BACKEND
  const refreshStaff = async () => {
    setStaffLoading(true);
    setStaffError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/owner/staff`, {
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to load staff details.");
      }

      const staffList = Array.isArray(result)
        ? result
        : result.staff || result.data || [];

      setStaff(staffList);
      setStaffLoaded(true);
    } catch (error) {
      setStaffError(error.message || "Unable to load staff details.");
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    if (page === "staff" && !staffLoaded) {
      refreshStaff();
    }
  }, [page, staffLoaded]);

  const refreshOrders = async () => {
    const [ordersResponse, historyResponse] = await Promise.all([
      fetch(`${API_BASE_URL}/api/admin/orders`, { credentials: "include" }),
      fetch(`${API_BASE_URL}/api/orders/history`, { credentials: "include" }),
    ]);
    const [ordersResult, historyResult] = await Promise.all([
      ordersResponse.json(),
      historyResponse.json(),
    ]);

    if (!ordersResponse.ok) {
      throw new Error(ordersResult.message || "Unable to refresh admin orders.");
    }
    if (!historyResponse.ok) {
      throw new Error(historyResult.message || "Unable to refresh order history.");
    }

    setApiOrders(Array.isArray(ordersResult) ? ordersResult : ordersResult.orders || []);
    setApiHistoryOrders(Array.isArray(historyResult) ? historyResult : historyResult.orders || []);
    setOrdersLoaded(true);
  };

  const updateOrderStatus = async (id, status, estimatedMinutes) => {
    setActionError("");

    if (ordersLoaded) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/orders/${encodeURIComponent(id)}/status`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            ...(status === "Preparing" ? { estimatedMinutes } : {}),
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to update order status.");
        }

        await refreshOrders();
      } catch (error) {
        setActionError(error.message || "Unable to update order status.");
      }

      return;
    }

    setActionError("Orders are still loading. Please try again.");
  };

  const confirmOrder = async (id) => {
    setActionError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/orders/${encodeURIComponent(id)}/confirm`, {
        method: "POST",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to confirm order.");
      }

      await Promise.all([refreshOrders(), refreshTables()]);

      if (selectedBill?.id) {
        await refreshBill(selectedBill.id);
      }
    } catch (error) {
      setActionError(error.message || "Unable to confirm order.");
    }
  };

  const refreshTables = async () => {
    const response = await fetch(`${API_BASE_URL}/api/admin/tables`, { credentials: "include" });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to refresh table status.");
    }

    setApiTables(result.tables || []);
    setTablesLoaded(true);
  };

  const openBill = async (billId) => {
    if (!billId) return;

    setBillLoading(true);
    setBillError("");
    setSelectedBill(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/bills/${encodeURIComponent(billId)}`, {
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to load the table bill.");
      }

      setSelectedBill(result.bill);
    } catch (error) {
      setBillError(error.message || "Unable to load the table bill.");
    } finally {
      setBillLoading(false);
    }
  };

  const refreshBill = async (billId) => {
    const response = await fetch(`${API_BASE_URL}/api/admin/bills/${encodeURIComponent(billId)}`, {
      credentials: "include",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to refresh the bill.");
    }

    setSelectedBill(result.bill);
  };

  const recordPayment = async () => {
    if (!selectedBill) return;

    setBillError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/bills/${encodeURIComponent(selectedBill.id)}/payment`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: selectedBill.totalAmount }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to record payment.");
      }

      await refreshBill(selectedBill.id);
    } catch (error) {
      setBillError(error.message || "Unable to record payment.");
    }
  };

  const closeBill = async () => {
    if (!selectedBill) return;

    setBillError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/bills/${encodeURIComponent(selectedBill.id)}/close`, {
        method: "POST",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to close bill.");
      }

      setSelectedBill(null);
      await refreshTables();
    } catch (error) {
      setBillError(error.message || "Unable to close bill.");
    }
  };

  const saveFood = (food) => {
    if (editingFood) {
      if (menuItems.length && onUpdateItem) {
        onUpdateItem(editingFood.id, food);
      } else {
        setDemoMenu((current) => current.map((item) => item.id === editingFood.id ? { ...item, ...food } : item));
      }
    } else {
      const newFood = { ...food, id: Date.now(), available: true };

      if (menuItems.length && onAddItem) {
        onAddItem(newFood);
      } else {
        setDemoMenu((current) => [...current, newFood]);
      }
    }

    setEditingFood(undefined);
  };

  const deleteFood = (food) => {
    if (menuItems.length && onDeleteItem) {
      onDeleteItem(food.id);
    } else {
      setDemoMenu((current) => current.filter((item) => item.id !== food.id));
    }

    setSpecialIds((current) => current.filter((id) => id !== food.id));
  };

  const updateFoodAvailability = (food) => {
    if (menuItems.length && onUpdateItem) {
      onUpdateItem(food.id, { available: !food.available });
    } else {
      setDemoMenu((current) => current.map((item) => item.id === food.id ? { ...item, available: !item.available } : item));
    }
  };

  // ADD OR UPDATE STAFF
  const saveStaff = async (staffData) => {
    setStaffError("");

    const isEditing = Boolean(editingStaff?._id);

    const url = isEditing
      ? `${API_BASE_URL}/api/owner/staff/${editingStaff._id}`
      : `${API_BASE_URL}/api/owner/staff`;

    const response = await fetch(url, {
      method: isEditing ? "PATCH" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(staffData),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to save staff details.");
    }

    await refreshStaff();
    setEditingStaff(undefined);
  };

  // DELETE STAFF
  const deleteStaff = async (staffMember) => {
    const confirmed = window.confirm(`Are you sure you want to delete ${staffMember.name}?`);

    if (!confirmed) return;

    setStaffError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/owner/staff/${staffMember._id}`, {
        method: "DELETE",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to delete staff member.");
      }

      await refreshStaff();
    } catch (error) {
      setStaffError(error.message || "Unable to delete staff member.");
    }
  };

  const specialFoods = allMenuItems.filter((item) => specialIds.includes(item.id));

  return (
    <div className="admin-dashboard">
      <header className="admin-topbar">
        <button className="admin-mobile-menu" type="button" aria-label="Open navigation" onClick={() => setMobileNavOpen((open) => !open)}>
          <span /><span /><span />
        </button>

        <span className="admin-topbar-label">Restaurant Admin</span>

        <div className="admin-topbar-actions">
          <div className="admin-notification-wrap">
            <button
              className={`admin-icon-button admin-notification-button ${notificationsOpen ? "is-active" : ""}`}
              type="button"
              aria-label="Notifications"
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Icon name="bell" />
              {liveOrders.length > 0 && <span className="admin-notification-dot" />}
            </button>

            {notificationsOpen && (
              <div className="admin-notification-popover">
                <strong>Notifications</strong>
                <p>{newOrderNotice || (liveOrders.length ? `${liveOrders.length} order${liveOrders.length === 1 ? "" : "s"} need attention.` : "You're all caught up.")}</p>
                <button type="button" onClick={() => { selectPage("orders"); setNotificationsOpen(false); }}>
                  View live orders <Icon name="arrow" size={15} />
                </button>
              </div>
            )}
          </div>

          <div className="admin-profile">
            <span className="admin-avatar">A</span>
            <span className="admin-profile-copy"><strong>Admin</strong><small>Restaurant team</small></span>
          </div>

          <button className="admin-logout" type="button" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <div className="admin-layout">
        {mobileNavOpen && (
          <button className="admin-nav-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
        )}

        <aside className={`admin-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
          <div className="admin-sidebar-heading">
            <span>WORKSPACE</span>
            <span className="admin-live-indicator">OPEN</span>
          </div>

          <nav className="admin-sidebar-nav" aria-label="Admin navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`admin-nav-link ${page === item.id ? "is-active" : ""}`}
                onClick={() => selectPage(item.id)}
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
                {item.id === "orders" && liveOrders.length > 0 && <span className="admin-nav-count">{liveOrders.length}</span>}
              </button>
            ))}
          </nav>

          <div className="admin-sidebar-footer">
            <span className="admin-sidebar-footer-icon"><Icon name="plate" size={18} /></span>
            <div><strong>Good service starts here.</strong><span>Stay on top of every order.</span></div>
          </div>
        </aside>

        <main className="admin-main">
          <div className="admin-content">
            <div className="admin-page-heading">
              <div>
                <p className="admin-eyebrow">RESTAURANT OPERATIONS</p>
                <h1>{NAV_ITEMS.find((item) => item.id === page)?.label}</h1>

                <p className="admin-page-subtitle">
                  {page === "overview" && "A clear view of what's happening in your restaurant today."}
                  {page === "orders" && "Keep every order moving smoothly from kitchen to table."}
                  {page === "menu" && "Manage dishes, prices and availability for your menu."}
                  {page === "specials" && "Keep today's featured dishes ready for your guests."}
                  {page === "tables" && "Check table availability across your dining room."}
                  {page === "history" && "Review orders completed or cancelled today."}
                  {page === "staff" && "Manage staff details, salary and employment status."}
                </p>
              </div>

              <div className="admin-date-chip"><span className="admin-date-dot" />Service in progress</div>
            </div>

            {(adminDataError || actionError) && (
              <p className="admin-form-error" role="alert">{actionError || adminDataError}</p>
            )}

            {page === "overview" && (
              <section className="admin-page-section">
                <div className="admin-summary-grid">
                  {summary.map((card, index) => (
                    <article className="admin-summary-card" key={card.label}>
                      <div className={`admin-summary-icon admin-summary-icon--${index}`}>
                        <Icon name={card.icon} size={21} />
                      </div>
                      <span className="admin-summary-label">{card.label}</span>
                      <strong className="admin-summary-count">{card.count}</strong>
                    </article>
                  ))}
                </div>

                <section className="admin-panel admin-overview-orders">
                  <div className="admin-panel-heading">
                    <div><p className="admin-eyebrow">SERVICE FLOOR</p><h2>Recent live orders</h2></div>
                    <button className="admin-text-button" type="button" onClick={() => selectPage("orders")}>
                      All live orders <Icon name="arrow" size={16} />
                    </button>
                  </div>

                  <OrdersTable
                    orders={liveOrders.slice(0, 4)}
                    onStatusChange={updateOrderStatus}
                    onConfirm={confirmOrder}
                    onView={setSelectedOrder}
                    estimatedMinutesByOrder={estimatedMinutesByOrder}
                    onEstimateChange={(id, minutes) => setEstimatedMinutesByOrder((current) => ({ ...current, [id]: minutes }))}
                    compact
                  />
                </section>

                <section className="admin-welcome-banner">
                  <span className="admin-welcome-icon"><Icon name="specials" size={23} /></span>
                  <div><strong>A thoughtful service makes a lasting impression.</strong><p>Keep your team aligned and every table cared for.</p></div>
                  <button type="button" onClick={() => selectPage("tables")}>
                    Check tables <Icon name="arrow" size={16} />
                  </button>
                </section>
              </section>
            )}

            {page === "orders" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">IN PROGRESS</p><h2>Live orders <span className="admin-heading-count">{liveOrders.length}</span></h2></div>
                  <span className="admin-sync-label"><span className="admin-date-dot" />Updated just now</span>
                </div>

                <OrdersTable orders={liveOrders} onStatusChange={updateOrderStatus} onConfirm={confirmOrder} onView={setSelectedOrder} estimatedMinutesByOrder={estimatedMinutesByOrder} onEstimateChange={(id, minutes) => setEstimatedMinutesByOrder((current) => ({ ...current, [id]: minutes }))} />

              </section>
            )}

            {page === "menu" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">YOUR KITCHEN, YOUR MENU</p><h2>Menu items <span className="admin-heading-count">{allMenuItems.length}</span></h2></div>
                  <button className="admin-button" type="button" onClick={() => setEditingFood(null)}>
                    <Icon name="plus" size={17} /> Add food
                  </button>
                </div>

                <div className="admin-menu-grid">
                  {allMenuItems.map((food) => (
                    <article className={`admin-food-card ${food.available ? "" : "is-unavailable"}`} key={food.id}>
                      <div className="admin-food-image-wrap">
                        {food.img
                          ? <img src={food.img} alt={food.name} className="admin-food-image" />
                          : <span className="admin-food-placeholder">{food.emoji ?? "🍽️"}</span>}
                        <span className={`admin-availability ${food.available ? "is-available" : ""}`}>
                          <span />{food.available ? "Available" : "Unavailable"}
                        </span>
                      </div>

                      <div className="admin-food-details">
                        <div className="admin-food-title-row">
                          <span className="admin-food-category">{food.category}</span>
                          <strong>Rs. {Number(food.price).toLocaleString("en-US")}</strong>
                        </div>
                        <h3>{food.name}</h3>
                        <p>{food.description || "A guest favourite, prepared fresh to order."}</p>

                        <div className="admin-food-actions">
                          <button className="admin-button admin-button--light admin-button--compact" type="button" onClick={() => setEditingFood(food)}>
                            Edit food
                          </button>
                          <button className="admin-food-icon-action" type="button" aria-label={`Delete ${food.name}`} onClick={() => deleteFood(food)}>
                            <Icon name="trash" size={17} />
                          </button>
                          <button
                            className={`admin-availability-toggle ${food.available ? "is-on" : ""}`}
                            type="button"
                            role="switch"
                            aria-checked={Boolean(food.available)}
                            aria-label={`${food.available ? "Mark unavailable" : "Mark available"}: ${food.name}`}
                            onClick={() => updateFoodAvailability(food)}
                          >
                            <span />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {!menuItems.length && <p className="admin-demo-note">Sample dishes are shown for this frontend demonstration.</p>}
              </section>
            )}

            {page === "specials" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">FEATURED FOR YOUR GUESTS</p><h2>Today's specials</h2></div>
                  <span className="admin-specials-count">{specialFoods.length} featured</span>
                </div>

                {specialFoods.length > 0 ? (
                  <div className="admin-specials-grid">
                    {specialFoods.map((food) => (
                      <article className="admin-special-card" key={food.id}>
                        <div className="admin-special-image-wrap">
                          {food.img ? <img src={food.img} alt={food.name} /> : <span>{food.emoji ?? "🍽️"}</span>}
                          <span className="admin-special-ribbon">TODAY'S PICK</span>
                        </div>

                        <div className="admin-special-details">
                          <div className="admin-special-title">
                            <h3>{food.name}</h3>
                            <strong>Rs. {Number(food.price).toLocaleString("en-US")}</strong>
                          </div>
                          <p>{food.description || "A delicious choice made fresh in our kitchen."}</p>
                          <span className={`admin-special-availability ${food.available ? "" : "is-unavailable"}`}>
                            <span />{food.available ? "Available to order" : "Currently unavailable"}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="admin-empty-state">No specials are featured right now. Add a dish to your menu to feature it here.</div>
                )}

                <div className="admin-special-hint">
                  <Icon name="specials" size={18} />
                  <span>Today's picks are selected from your current menu.</span>
                  <button type="button" onClick={() => selectPage("menu")}>Manage menu <Icon name="arrow" size={15} /></button>
                </div>
              </section>
            )}

            {page === "tables" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">DINING ROOM</p><h2>Table status</h2></div>
                  <div className="admin-table-legend"><span><i className="is-available" />Available</span><span><i />Occupied</span></div>
                </div>

                <div className="admin-tables-grid">
                  {tables.map((table) => (
                    <button
                      key={`${table.restaurantId || "demo"}-${table.number}`}
                      className={`admin-table-card ${table.status === "Occupied" ? "is-occupied" : ""}`}
                      type="button"
                      disabled={!table.activeBill?._id}
                      onClick={() => openBill(table.activeBill?._id)}
                      aria-label={`${table.restaurantName ? `${table.restaurantName}, ` : ""}Table ${table.number}, ${table.status}${table.activeBill?._id ? ". View active bill" : ""}`}
                    >
                      {table.restaurantName && <span className="admin-table-number">{table.restaurantName}</span>}
                      <span className="admin-table-number">TABLE</span>
                      <strong>{table.number}</strong>
                      <span className="admin-table-status"><i />{table.status}{table.activeBill?._id ? " · View bill" : ""}</span>
                    </button>
                  ))}
                </div>

                {billLoading && <p className="admin-demo-note" role="status">Loading bill details…</p>}
                {tablesLoaded && !tables.length && <div className="admin-empty-state">No restaurant tables were found.</div>}
                {!tablesLoaded && <p className="admin-demo-note">Live table availability is loading or unavailable.</p>}
              </section>
            )}

            {page === "history" && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><p className="admin-eyebrow">COMPLETED SERVICE</p><h2>Order history <span className="admin-heading-count">{historyOrders.length}</span></h2></div>
                </div>

                <OrdersTable orders={historyOrders} onStatusChange={updateOrderStatus} onConfirm={confirmOrder} onView={setSelectedOrder} history />

                {!historyOrders.length && <div className="admin-empty-state">Completed orders will appear here.</div>}
              </section>
            )}

            {/* STAFF DETAILS PAGE */}
            {page === "staff" && (
              <section className="admin-panel admin-staff-panel">
                <div className="admin-panel-heading">
                  <div>
                    <p className="admin-eyebrow">TEAM MANAGEMENT</p>
                    <h2>Staff members <span className="admin-heading-count">{staff.length}</span></h2>
                  </div>

                  <button className="admin-button" type="button" onClick={() => setEditingStaff(null)}>
                    <Icon name="plus" size={17} /> Add staff
                  </button>
                </div>

                {staffError && !adminDataError.includes(staffError) && (
                  <p className="admin-form-error" role="alert">{staffError}</p>
                )}

                {staffLoading && <p className="admin-demo-note" role="status">Loading staff details...</p>}

                {!staffLoading && staff.length > 0 && (
                  <div className="admin-table-scroll">
                    <table className="admin-orders-table admin-staff-table">
                      <thead>
                        <tr>
                          <th>Staff ID</th>
                          <th>Name</th>
                          <th>Position</th>
                          <th>Join Date</th>
                          <th>Monthly Salary</th>
                          <th>Contact</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {staff.map((member) => (
                          <tr key={member._id}>
                            <td><strong className="admin-order-number">{member.staffId || "—"}</strong></td>
                            <td>{member.name}</td>
                            <td>{member.position}</td>
                            <td>{member.joinDate ? new Date(member.joinDate).toLocaleDateString() : "—"}</td>
                            <td>Rs. {Number(member.monthlySalary || 0).toLocaleString("en-US")}</td>
                            <td>{member.contact || "—"}</td>
                            <td><StatusBadge status={member.status || "Active"} /></td>
                            <td>
                              <div className="admin-order-actions">
                                <button
                                  className="admin-button admin-button--light admin-button--compact"
                                  type="button"
                                  onClick={() => setEditingStaff(member)}
                                >
                                  Edit
                                </button>

                                <button
                                  className="admin-food-icon-action"
                                  type="button"
                                  aria-label={`Delete ${member.name}`}
                                  onClick={() => deleteStaff(member)}
                                >
                                  <Icon name="trash" size={17} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!staffLoading && staffLoaded && staff.length === 0 && (
                  <div className="admin-empty-state">
                    No staff members found. Click "Add staff" to add your first staff member.
                  </div>
                )}
              </section>
            )}
          </div>
        </main>
      </div>

      {selectedOrder && (
        <OrderDetails order={selectedOrder} onClose={() => setSelectedOrder(null)} />
      )}

      {(selectedBill || billLoading || billError) && (
        <BillDetails
          bill={selectedBill}
          loading={billLoading}
          error={billError}
          onClose={() => { setSelectedBill(null); setBillError(""); }}
          onRecordPayment={recordPayment}
          onCloseBill={closeBill}
        />
      )}

      {editingFood !== undefined && (
        <FoodEditor
          key={editingFood?.id ?? "new-food"}
          item={editingFood || undefined}
          onClose={() => setEditingFood(undefined)}
          onSave={saveFood}
        />
      )}

      {editingStaff !== undefined && (
        <StaffEditor
          key={editingStaff?._id || "new-staff"}
          staff={editingStaff || undefined}
          onClose={() => setEditingStaff(undefined)}
          onSave={saveStaff}
        />
      )}
    </div>
  );
}

function OrdersTable({ orders, onStatusChange, onConfirm, onView, estimatedMinutesByOrder = {}, onEstimateChange, compact = false, history = false }) {
  if (!orders.length) {
    return <div className="admin-empty-state">No {history ? "previous" : "live"} orders to show.</div>;
  }

  const nextStatuses = {
    "Pending Confirmation": ["Cancelled"],
    Confirmed: ["Preparing", "Cancelled"],
    Preparing: ["Ready", "Cancelled"],
    Ready: ["Served", "Completed", "Cancelled"],
  };

  return (
    <div className={`admin-table-scroll ${compact ? "is-compact" : ""}`}>
      <table className="admin-orders-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Table</th>
            <th>Food items</th>
            <th>Qty</th>
            <th>Date / time</th>
            <th>Total</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <strong className="admin-order-number">#{order.number}</strong>
                {order.restaurantName && <small className="admin-order-restaurant">{order.restaurantName}</small>}
              </td>
              <td><span className="admin-table-cell">Table {order.table}</span></td>
              <td>
                <div className="admin-order-items">
                  {order.lineItems?.length
                    ? order.lineItems.map((item, index) => (
                      <span key={`${item.name}-${index}`}>
                        {item.name} × {item.quantity}
                        {formatCustomizationSnapshot(item).length > 0 && (
                          <small>{formatCustomizationSnapshot(item).join(" · ")}</small>
                        )}
                      </span>
                    ))
                    : order.items.map((item) => <span key={item}>{item}</span>)}
                </div>
              </td>
              <td>{order.quantity}</td>
              <td>
                <span className="admin-time-cell"><Icon name="clock" size={15} />{order.date} {order.time}</span>
                {order.servedAt && <small className="admin-order-restaurant">Served at {new Date(order.servedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>}
              </td>
              <td>Rs. {order.totalAmount.toLocaleString("en-US")}</td>
              <td><StatusBadge status={order.status} /></td>
              <td>
                <div className="admin-order-actions">
                  <button className="admin-view-button" type="button" onClick={() => onView(order)}>
                    <Icon name="eye" size={15} /><span>View</span>
                  </button>

                  {!history && order.status === "Pending Confirmation" && (
                    <button className="admin-button admin-button--compact" type="button" onClick={() => onConfirm(order.id)}>
                      Confirm
                    </button>
                  )}

                  {!history && nextStatuses[order.status]?.length > 0 && (
                    <select
                      className="admin-status-select"
                      value={order.status}
                      aria-label={`Update status for order ${order.number}`}
                      onChange={(event) => onStatusChange(
                        order.id,
                        event.target.value,
                        event.target.value === "Preparing"
                          ? estimatedMinutesByOrder[order.id] ?? 15
                          : undefined
                      )}
                    >
                      <option value={order.status}>{order.status}</option>
                      {nextStatuses[order.status].map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  )}
                  {!history && order.status === "Confirmed" && (
                    <select
                      className="admin-status-select"
                      value={estimatedMinutesByOrder[order.id] ?? 15}
                      aria-label={`Estimated preparation time for order ${order.number}`}
                      onChange={(event) => onEstimateChange?.(order.id, Number(event.target.value))}
                    >
                      {[10, 15, 20, 30, 45].map((minutes) => (
                        <option key={minutes} value={minutes}>{minutes} min</option>
                      ))}
                    </select>
                  )}
                  {!history && order.status === "Preparing" && (
                    <button
                      className="admin-button admin-button--compact"
                      type="button"
                      disabled={(order.estimatedMinutes ?? 15) >= 180}
                      onClick={() => onStatusChange(
                        order.id,
                        "Preparing",
                        Math.min(180, (order.estimatedMinutes ?? 15) + 5)
                      )}
                    >
                      Add 5 min
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatCustomizationSnapshot(item) {
  return (item.customizations || [])
    .map((customization) => {
      const selectedValues = (customization.values || []).map((value) => {
        const price = Number(value.price || 0);
        const priceLabel = price
          ? ` (${price > 0 ? "+" : "-"}Rs. ${Math.abs(price).toLocaleString("en-US")})`
          : "";
        return `${value.label}${priceLabel}`;
      });
      const value = selectedValues.length
        ? selectedValues.join(", ")
        : String(customization.value || "").trim();

      return value ? `${customization.label}: ${value}` : "";
    })
    .filter(Boolean);
}

function OrderDetails({ order, onClose }) {
  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal admin-order-modal" role="dialog" aria-modal="true" aria-labelledby="order-details-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">ORDER DETAILS</p>
            <h2 id="order-details-title">Order #{order.number}</h2>
          </div>
          <button className="admin-icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <div className="admin-order-detail-meta">
          <span>{order.restaurantName ? `${order.restaurantName} · ` : ""}Table {order.table}</span>
          <span>{order.date} · {order.time}</span>
          <StatusBadge status={order.status} />
        </div>

        <div className="admin-order-detail-items">
          <strong>Items ({order.quantity})</strong>
          {order.lineItems.length
            ? order.lineItems.map((item, index) => {
              const extras = (item.addOns || []).reduce((total, addOn) => total + Number(addOn.price || 0), 0);

              return (
                <p key={`${item.name}-${index}`}>
                  {item.name} × {item.quantity} · Rs. {((item.price + extras) * item.quantity).toLocaleString("en-US")}
                  {!item.customizations?.length && item.removedIngredients?.length > 0 && <small> · Without {item.removedIngredients.join(", ")}</small>}
                  {!item.customizations?.length && item.portionSize && <small> · Portion: {item.portionSize}</small>}
                  {!item.customizations?.length && item.patty && <small> · Patty: {item.patty}</small>}
                  {!item.customizations?.length && item.seasoning && <small> · Seasoning: {item.seasoning}</small>}
                  {formatCustomizationSnapshot(item).map((detail) => (
                    <small key={detail}> · {detail}</small>
                  ))}
                  {!item.customizations?.length && item.drink && <small> · Drink: {item.drink}</small>}
                  {!item.customizations?.length && item.specialInstructions && <small> · {item.specialInstructions}</small>}
                </p>
              );
            })
            : order.items.map((item) => <p key={item}>{item}</p>)}
        </div>

        <p><strong>Order total: Rs. {order.totalAmount.toLocaleString("en-US")}</strong></p>
        <button className="admin-button admin-order-modal-close" type="button" onClick={onClose}>Close</button>
      </section>
    </div>
  );
}

function BillDetails({ bill, loading, error, onClose, onRecordPayment, onCloseBill }) {
  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal admin-order-modal" role="dialog" aria-modal="true" aria-labelledby="bill-details-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">ACTIVE TABLE BILL</p>
            <h2 id="bill-details-title">{bill ? `${bill.restaurantName} · Table ${bill.tableNumber}` : "Table bill"}</h2>
          </div>
          <button className="admin-icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        {loading && <p role="status">Loading bill details…</p>}
        {error && <p className="admin-form-error" role="alert">{error}</p>}

        {bill && (
          <>
            <div className="admin-order-detail-meta">
              <span>{bill.billStatus}</span>
              <span>Payment: {bill.paymentStatus}</span>
            </div>

            <div className="admin-bill-orders">
              {bill.orders.map((order) => (
                <section key={order._id}>
                  <strong>Order #{order.orderNumber} · {order.status}</strong>
                  {order.items.map((item, index) => {
                    const extras = (item.addOns || []).reduce((total, addOn) => total + Number(addOn.price || 0), 0);

                    return (
                      <p key={`${item.name}-${index}`}>
                        {item.name} × {item.quantity} · Rs. {((item.price + extras) * item.quantity).toLocaleString("en-US")}
                      </p>
                    );
                  })}
                </section>
              ))}
            </div>

            {bill.pendingOrders?.length > 0 && (
              <p className="admin-form-error" role="status">
                {bill.pendingOrders.length} order{bill.pendingOrders.length === 1 ? "" : "s"} awaiting admin confirmation; resolve them before payment.
              </p>
            )}

            <p className="admin-bill-total"><strong>Total: Rs. {Number(bill.totalAmount).toLocaleString("en-US")}</strong></p>

            {bill.paidAt && <p>Paid {new Date(bill.paidAt).toLocaleString()}</p>}

            <div className="admin-modal-actions">
              {bill.paymentStatus !== "Paid" && bill.billStatus === "Open" && (
                <button className="admin-button" type="button" onClick={onRecordPayment} disabled={Boolean(bill.pendingOrders?.length)}>
                  Record full payment
                </button>
              )}

              {bill.paymentStatus === "Paid" && bill.billStatus === "Open" && (
                <button className="admin-button" type="button" onClick={onCloseBill}>
                  Close bill and release table
                </button>
              )}

              {bill.billStatus === "Closed" && <span>Bill closed; table is available.</span>}
            </div>
          </>
        )}

        {!bill && !loading && (
          <button className="admin-button admin-order-modal-close" type="button" onClick={onClose}>Close</button>
        )}
      </section>
    </div>
  );
}

export default ManagementPage;
