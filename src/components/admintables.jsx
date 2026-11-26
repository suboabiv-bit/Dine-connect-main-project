import { useTables } from "./tablenumber";

function AdminTables() {
  const { tables, releaseTable } = useTables();

  return (
    <section style={{ padding: 20 }}>
      <h2>Tables</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 190px)", gap: 14 }}>
        {tables.map((t) => (
          <div
            key={t.number}
            style={{
              padding: 16,
              borderRadius: 12,
              border: `2px solid ${t.status === "booked" ? "#c0392b" : "#27ae60"}`,
              background: t.status === "booked" ? "#fdecea" : "#e8f8ef",
            }}
          >
            <h3>Table {String(t.number).padStart(2, "0")}</h3>
            {t.status === "available" ? (
              <p style={{ color: "#27ae60" }}>✅ Available</p>
            ) : (
              <>
                <p style={{ color: "#c0392b" }}>🔴 Table {t.number} is booked</p>
                <small>Until the customer pays the bill</small>
                <br />
                <button onClick={() => releaseTable(t.number)}>Mark as Paid</button>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export default AdminTables;