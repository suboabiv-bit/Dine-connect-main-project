
import { useState } from "react";
import "./firstpage.css";
import { useTables } from "../tablenumber";

const imageFiles = import.meta.glob("./*.{png,jpg,jpeg,webp,svg}", {
  eager: true,
  import: "default",
});

const allKeys = Object.keys(imageFiles);

const logoKey = allKeys.find((path) =>
  path.toLowerCase().includes("logo")
);
const logo = logoKey ? imageFiles[logoKey] : "";

const photoKey =
  allKeys.find((path) => path.toLowerCase().includes("home")) ||
  allKeys.find((path) => path !== logoKey);

const photo = photoKey ? imageFiles[photoKey] : "";

const twoDigits = (value) => {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 2);
  return digits ? digits.padStart(2, "0") : "";
};

function FirstPage({
  table = "01",
  restaurantSlug = "",
  onTableChange,
  onStart,
  onLogin,
}) {
  const urlTable = twoDigits(
    new URLSearchParams(window.location.search).get("table")
  );

  const [tableNo, setTableNo] = useState(
    urlTable || twoDigits(table) || "01"
  );

  const [fromQr, setFromQr] = useState(Boolean(urlTable));
  const [editing, setEditing] = useState(false);
  const [warning, setWarning] = useState("");

  const { tables, tablesLoading, tablesError } = useTables();

  const currentTable = tables.find(
    (t) => t.number === Number(tableNo)
  );

  const isBooked = currentTable?.status === "booked";
  const hasLiveAvailability = Boolean(restaurantSlug);

  const chooseTable = (num) => {
    const selected = twoDigits(num);

    setTableNo(selected);
    onTableChange?.(selected);
    setFromQr(false);
    setWarning("");
  };

  const cleanTable = () => twoDigits(tableNo) || "01";

  const finishEditing = () => {
    setTableNo(cleanTable());
    setEditing(false);
  };

  const startEditing = () => {
    setEditing(true);
    setFromQr(false);
  };

  // START ORDERING
  const handleStart = () => {
    const t = cleanTable();

    setWarning("");

    if (
      hasLiveAvailability &&
      (tablesLoading || !currentTable || isBooked)
    ) {
      setWarning(
        isBooked
          ? `Table ${t} is occupied. Please choose an available table.`
          : "Select an available table before ordering."
      );
      return;
    }

    if (typeof onStart !== "function") {
      setWarning("onStart is not connected in App.jsx");
      console.error("FirstPage: onStart prop was not passed.");
      return;
    }

    localStorage.setItem("selectedTable", Number(t));

    onStart(t);
  };

  return (
    <div className="home-page">

      {/* TOP GREEN NAVBAR */}
      <nav className="home-nav">
        <div className="home-logo">
          {logo ? (
            <img
              className="home-logo-img"
              src={logo}
              alt="DineConnect logo"
            />
          ) : (
            <span className="home-logo-icon">🍴</span>
          )}

          <b>
            Dine<span>Connect</span>
          </b>
        </div>

        <div className="home-tagline">
          <span>Scan order and enjoy</span>
        </div>
      </nav>

      {/* MIDDLE SECTION */}
      <section className="home-hero">

        {/* LEFT SIDE */}
        <div className="home-left">

          <span className="home-leaf one">🌿</span>
          <span className="home-leaf two">🌿</span>

          <div className="home-chef-row">
            <i></i>
            <span>👨‍🍳</span>
            <i></i>
          </div>

          <h2 className="home-welcome">
            Welcome to
          </h2>

          <h1 className="home-brand">
            Dine<span>Connect</span>
          </h1>

          <div className="home-slogan">
            <i></i>
            <span>Scan. Order. Track. Enjoy.</span>
            <i></i>
          </div>

          {/* AVAILABLE TABLES */}
          <div className="home-table-list">

            {!hasLiveAvailability && (
              <p className="home-warning">.</p>
            )}

            {hasLiveAvailability &&
              !tablesLoading &&
              tables.length === 0 &&
              !tablesError && (
                <p className="home-warning">
                  No tables are configured for this restaurant.
                </p>
              )}

            {tablesError && (
              <p className="home-warning" role="alert">
                {tablesError}
              </p>
            )}

            {tables.map((t) => (
              <button
                key={t.number}
                type="button"
                className={`home-table-btn ${
                  Number(tableNo) === t.number ? "active" : ""
                } ${
                  t.status === "booked" ? "occupied" : ""
                }`}
                disabled={t.status === "booked"}
                aria-pressed={Number(tableNo) === t.number}
                onClick={() => chooseTable(t.number)}
              >
                Table {String(t.number).padStart(2, "0")}{" "}
                {t.status === "booked" ? "· Occupied" : ""}
              </button>
            ))}

            {hasLiveAvailability && tablesLoading && (
              <p className="home-warning">
                Loading table availability…
              </p>
            )}

          </div>

          {/* TABLE DETECTED BOX */}
          <div className="home-table-box">

            <div className="home-table-check">✓</div>

            <div className="home-table-text">

              <h3>
                Table No.{" "}

                {editing ? (
                  <input
                    className="home-table-input"
                    value={tableNo}
                    maxLength={2}
                    autoFocus
                    onChange={(e) =>
                      setTableNo(
                        e.target.value.replace(/\D/g, "")
                      )
                    }
                    onBlur={finishEditing}
                    onKeyDown={(e) =>
                      e.key === "Enter" && finishEditing()
                    }
                  />
                ) : (
                  <button
                    type="button"
                    className="home-table-number-button"
                    onClick={startEditing}
                    title="Click to change table number"
                  >
                    {tableNo}
                  </button>
                )}

                {" "}

                {isBooked
                  ? "is Occupied ❌"
                  : fromQr
                  ? "Detected!"
                  : "Selected!"}

              </h3>

              <p>Welcome to DineConnect</p>

            </div>
          </div>

          {warning && (
            <p className="home-warning">
              {warning}
            </p>
          )}

          {/* START ORDERING BUTTON */}
          <button
            className="home-start-button"
            onClick={handleStart}
            disabled={
              hasLiveAvailability &&
              (tablesLoading || !currentTable || isBooked)
            }
          >
            🍴 Start Ordering →
          </button>

          {/* SINGLE LOGIN BUTTON */}
          <div className="home-login-row">
            <button
              type="button"
              className="home-outline-button"
              onClick={onLogin}
            >
              <span>🔐</span>
              Login
            </button>
          </div>

        </div>

        {/* RIGHT SIDE FOOD PICTURE */}
        <div className="home-right">
          {photo ? (
            <img
              className="home-photo"
              src={photo}
              alt="Delicious food"
            />
          ) : (
            <div className="home-photo-fallback">
              🥩🍟🥗
            </div>
          )}
        </div>

      </section>

      {/* BOTTOM GREEN BAR */}
      <footer className="home-bottom">
        <i></i>
        <span>🍴</span>
        <i></i>
      </footer>

    </div>
  );
}

export default FirstPage;
