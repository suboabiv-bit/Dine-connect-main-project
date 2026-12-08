import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { API_BASE_URL, apiFetch as fetch } from "../config/api";

const TableContext = createContext();

export function TableProvider({ children }) {
  const restaurantSlug = new URLSearchParams(window.location.search).get("restaurant")?.trim() || "";
  const [tables, setTables] = useState([]);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [tablesError, setTablesError] = useState("");
  const tablesLoading = Boolean(restaurantSlug && !tablesLoaded && !tablesError);
  const requestSequence = useRef(0);

  const refreshTables = useCallback(async () => {
    const requestId = ++requestSequence.current;
    if (!restaurantSlug) {
      setTables([]);
      setTablesError("");
      setTablesLoaded(true);
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/public/restaurants/${encodeURIComponent(restaurantSlug)}/tables`
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to load table availability.");
      if (requestId !== requestSequence.current) return;
      setTables((result.tables || []).map((table) => ({
        ...table,
        number: Number(table.tableNumber),
        status: table.status === "Occupied" ? "booked" : "available",
      })));
      setTablesError("");
      setTablesLoaded(true);
    } catch (error) {
      if (requestId !== requestSequence.current) return;
      setTablesError(error.message || "Unable to load table availability.");
      setTablesLoaded(true);
    }
  }, [restaurantSlug]);

  useEffect(() => {
    if (!restaurantSlug) return undefined;
    refreshTables();
    const timer = window.setInterval(refreshTables, 5000);
    const onFocus = () => refreshTables();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      requestSequence.current += 1;
    };
  }, [refreshTables, restaurantSlug]);

  const bookTable = useCallback(() => refreshTables(), [refreshTables]);
  const releaseTable = useCallback(() => refreshTables(), [refreshTables]);

  return (
    <TableContext.Provider value={{
      tables,
      tablesLoading,
      tablesError,
      refreshTables,
      bookTable,
      releaseTable,
    }}>
      {children}
    </TableContext.Provider>
  );
}

export const useTables = () => useContext(TableContext);
