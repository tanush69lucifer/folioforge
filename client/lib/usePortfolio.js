'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Loads GET /portfolios/me. state: { loading, error, data: { portfolio, render, publicUrl } | null (none yet) } */
export function usePortfolio() {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { data } = await api('/portfolios/me');
      setState({ loading: false, error: null, data });
    } catch (e) {
      if (e.code === 'NO_PORTFOLIO') setState({ loading: false, error: null, data: null });
      else setState({ loading: false, error: e, data: null });
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load, setData: (data) => setState((s) => ({ ...s, data })) };
}
