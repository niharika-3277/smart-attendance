import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../auth/api";
import { todayISO } from "../utils/format";

export default function useTodayAttendance() {
  const [state, setState] = useState({ record: null, loading: true, error: "" });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setState((previous) => ({ ...previous, loading: true, error: "" }));
    }
    try {
      const today = todayISO();
      const { data } = await api.get("attendance/", {
        params: { date_from: today, date_to: today },
      });
      setState({ record: data[0] || null, loading: false, error: "" });
    } catch (err) {
      if (!silent) {
        setState({
          record: null,
          loading: false,
          error: getErrorMessage(err, "Could not load today's status."),
        });
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}