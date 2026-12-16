import { useDeferredValue, useEffect, useState } from "react";
import { CalendarClock, CircleDollarSign, RefreshCw, Search, Users, WalletCards } from "lucide-react";

import { PaymentModal } from "../../reservations/PaymentModal";
import { apiFetch } from "../../../services/apiFetch";
import { BadgePill, FilterField, KpiCard, SummaryCard } from "./SummaryParts";

const AGING_LABELS = {
  hoy: "Hoy",
  "1_30": "1 a 30 días",
  "31_60": "31 a 60 días",
  "61_90": "61 a 90 días",
  "91_mas": "Más de 90 días",
};

const AGING_TONES = {
  hoy: "blue",
  "1_30": "emerald",
  "31_60": "amber",
  "61_90": "rose",
  "91_mas": "violet",
};

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function money(value) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value || 0));
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalize(data) {
  return Array.isArray(data) ? data : data?.results || [];
}

export function PendingBalancesView() {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [cutoff, setCutoff] = useState(todayKey());
  const [professional, setProfessional] = useState("");
  const [aging, setAging] = useState("");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState("antiguedad");
  const [professionals, setProfessionals] = useState([]);
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch("/api/profesionales/")
      .then(async (response) => ({ response, body: await readJson(response) }))
      .then(({ response, body }) => {
        if (active && response.ok) setProfessionals(normalize(body));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ fecha_corte: cutoff, orden: order });
    if (deferredQuery.trim()) params.set("q", deferredQuery.trim());
    if (professional) params.set("profesional", professional);
    if (aging) params.set("antiguedad", aging);
    if (status) params.set("estado", status);

    setLoading(true);
    setError("");
    apiFetch(`/api/pagos/saldos-pendientes/?${params}`, { signal: controller.signal })
      .then(async (response) => ({ response, body: await readJson(response) }))
      .then(({ response, body }) => {
        if (!response.ok) throw new Error(body?.detail || "No se pudo cargar la cartera pendiente.");
        setData(body);
      })
      .catch((failure) => {
        if (failure.name !== "AbortError") setError(failure.message || "No se pudo cargar la cartera pendiente.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [aging, cutoff, deferredQuery, order, professional, refresh, status]);

  const totals = data?.totales || {};
  const rows = data?.results || [];

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-[#f6f8fc] p-4 sm:p-6">
      <div className="mx-auto max-w-full space-y-4">
        <section className="rounded-3xl bg-gradient-to-r from-[#071d44] via-[#0a2f68] to-[#1746D1] p-5 text-white shadow-[0_18px_50px_rgba(7,29,68,.2)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.16em] text-blue-100">
                <CircleDollarSign className="h-3.5 w-3.5" /> Cuentas por cobrar
              </span>
              <h2 className="mt-3 text-2xl font-black">Saldos pendientes</h2>
              <p className="mt-1 max-w-2xl text-xs text-blue-100/70">
                Cartera por cita calculada con el total autorizado menos todos los abonos registrados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRefresh((value) => value + 1)}
              disabled={loading}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-xs font-black hover:bg-white/15 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar
            </button>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Saldo pendiente" value={money(totals.saldo_pendiente)} helper={`${totals.citas || 0} citas`} icon={WalletCards} tone="rose" />
          <KpiCard label="Total facturado" value={money(totals.monto_facturado)} helper="Citas visibles" icon={CircleDollarSign} tone="blue" />
          <KpiCard label="Total abonado" value={money(totals.monto_cobrado)} helper="Aplicado a la cartera" icon={CalendarClock} tone="emerald" />
          <KpiCard label="Pacientes" value={totals.pacientes || 0} helper="Con saldo pendiente" icon={Users} tone="violet" />
        </div>

        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-6">
          <FilterField label="Buscar" helper="Paciente, servicio o ID de cita">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-xs" placeholder="Buscar..." />
            </div>
          </FilterField>
          <FilterField label="Fecha de corte">
            <input type="date" value={cutoff} onChange={(event) => setCutoff(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs" />
          </FilterField>
          <FilterField label="Profesional">
            <select value={professional} onChange={(event) => setProfessional(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs">
              <option value="">Todos</option>
              {professionals.map((item) => <option key={item.id} value={item.id}>{item.full_name || item.username}</option>)}
            </select>
          </FilterField>
          <FilterField label="Antigüedad">
            <select value={aging} onChange={(event) => setAging(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs">
              <option value="">Todos los tramos</option>
              {Object.entries(AGING_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </FilterField>
          <FilterField label="Estado">
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs">
              <option value="">Todos</option>
              <option value="reservado">Reservado</option>
              <option value="confirmado">Confirmado</option>
              <option value="completado">Completado</option>
            </select>
          </FilterField>
          <FilterField label="Ordenar">
            <select value={order} onChange={(event) => setOrder(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs">
              <option value="antiguedad">Mayor antigüedad</option>
              <option value="saldo">Mayor saldo</option>
              <option value="fecha">Fecha reciente</option>
              <option value="paciente">Paciente</option>
            </select>
          </FilterField>
        </div>

        <SummaryCard title="Antigüedad de saldos" subtitle="Distribución de la cartera visible según la fecha de la cita.">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {(data?.antiguedad || []).map((item) => (
              <div key={item.tramo} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <BadgePill label={AGING_LABELS[item.tramo] || item.tramo} tone={AGING_TONES[item.tramo]} />
                <p className="mt-3 text-lg font-black text-slate-900">{money(item.saldo)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{item.citas} cita(s)</p>
              </div>
            ))}
          </div>
        </SummaryCard>

        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4">
            <h3 className="text-sm font-black text-slate-900">Detalle de cartera</h3>
            <p className="mt-1 text-[10px] text-slate-500">Cada fila representa el saldo vigente de una cita.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3">Cita</th><th>Paciente</th><th>Fecha</th><th>Servicio</th><th>Profesional</th><th>Total</th><th>Abonado</th><th>Saldo</th><th>Antigüedad</th><th className="px-4 text-right">Acción</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.cita_id} className="text-xs hover:bg-slate-50">
                    <td className="px-4 py-3 font-black text-slate-900">#{row.cita_id}</td>
                    <td className="font-bold text-slate-800">{row.paciente_nombre}</td>
                    <td className="text-slate-600">{row.fecha_cita} · {String(row.hora_cita || "").slice(0, 5)}</td>
                    <td className="text-slate-600">{row.servicio_nombre}</td>
                    <td className="text-slate-600">{row.profesional_nombre}</td>
                    <td>{money(row.monto_final)}</td>
                    <td className="font-bold text-emerald-700">{money(row.total_pagado)}</td>
                    <td className="font-black text-rose-700">{money(row.saldo)}</td>
                    <td><BadgePill label={`${AGING_LABELS[row.tramo_antiguedad]} · ${row.dias_antiguedad} días`} tone={AGING_TONES[row.tramo_antiguedad]} /></td>
                    <td className="px-4 text-right"><button type="button" onClick={() => setSelected(row)} className="rounded-xl bg-blue-700 px-3 py-2 text-[10px] font-black text-white hover:bg-blue-800">Registrar pago</button></td>
                  </tr>
                ))}
                {!rows.length && !loading && <tr><td colSpan="10" className="p-10 text-center text-sm text-slate-400">No hay saldos pendientes con estos filtros.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {selected && (
        <PaymentModal
          bloquearTotal
          cita={{
            ...selected,
            id: selected.cita_id,
            anticipo: selected.total_pagado,
          }}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            setRefresh((value) => value + 1);
          }}
        />
      )}
    </div>
  );
}
