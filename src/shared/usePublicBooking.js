import { useEffect, useMemo, useRef, useState } from "react";
import { buildSlots, nextDays } from "../lib/schedule";
import { CLINIC } from "./clinicData";
import { publicApiFetch } from "../services/publicApi";

export function bookingDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fechaLocal(valor) {
  const [anio, mes, dia] = valor.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function minutes(value = "") {
  const [hours = 0, mins = 0] = String(value).split(":").map(Number);
  return hours * 60 + mins;
}

function serviceDuration(service) {
  const value = service?.duration || service?.duracion;

  if (!value) return 60;

  const [hours = 0, mins = 0, seconds = 0] = String(value)
    .split(":")
    .map(Number);

  return Math.max(1, hours * 60 + mins + seconds / 60) || 60;
}

function busyRanges(data) {
  const list = Array.isArray(data) ? data : data?.results || [];

  return list
    .filter((item) => item.hora_inicio)
    .map((item) => {
      const start = minutes(item.hora_inicio);

      return {
        start,
        end: item.hora_termina ? minutes(item.hora_termina) : start + 60,
      };
    });
}

function busyAgendas(data) {
  if (Array.isArray(data?.agendas)) {
    return data.agendas.map((agenda) => {
      const ranges = busyRanges(agenda?.ocupaciones || []);

      if (!Object.prototype.hasOwnProperty.call(agenda || {}, "jornada")) {
        return ranges;
      }

      if (!agenda.jornada) {
        return [{ start: 0, end: 24 * 60 }];
      }

      return [
        ...ranges,
        {
          start: 0,
          end: minutes(agenda.jornada.hora_inicio),
        },
        {
          start: minutes(agenda.jornada.hora_termina),
          end: 24 * 60,
        },
      ];
    });
  }

  return [busyRanges(data)];
}

function bookingSchedule(data) {
  const jornadas = (data?.agendas || [])
    .map((agenda) => agenda?.jornada)
    .filter(Boolean);

  if (!jornadas.length) return null;

  return {
    start: Math.min(...jornadas.map((jornada) => minutes(jornada.hora_inicio))),
    end: Math.max(...jornadas.map((jornada) => minutes(jornada.hora_termina))),
  };
}

// Consulta centralizada de disponibilidad.
async function consultarAgenda(fecha, signal) {
  const response = await publicApiFetch(
    `/api/public/agenda/?fecha=${encodeURIComponent(fecha)}`,
    { signal },
  );

  if (!response.ok) {
    throw new Error("No se pudo consultar la agenda.");
  }

  const data = await response.json();

  return {
    date: fecha,
    status: "ready",
    agendas: busyAgendas(data),
    jornada: bookingSchedule(data),
    sinProfesionales: Array.isArray(data?.agendas) && data.agendas.length === 0,
  };
}

// Genera los horarios aplicando las mismas reglas
// para la agenda y el buscador mensual.
function calcularHorarios(fecha, disponibilidad, duracion, ahora) {
  const fechaSeleccionada = fechaLocal(fecha);
  const fechaActual = bookingDateKey(ahora);
  const esSabado = fechaSeleccionada.getDay() === 6;

  // No permitir fechas pasadas ni domingos.
  if (fecha < fechaActual || fechaSeleccionada.getDay() === 0) {
    return [];
  }

  if (
    disponibilidad.status !== "ready" ||
    disponibilidad.date !== fecha ||
    disponibilidad.sinProfesionales
  ) {
    return [];
  }

  return buildSlots(fechaSeleccionada, disponibilidad.jornada).map((slot) => {
    const inicio = minutes(slot.label);
    const fin = inicio + duracion;

    // Los sábados la atención termina a las 14:00.
    const limiteHorario = esSabado
      ? Math.min(slot.dayEnd, 14 * 60)
      : slot.dayEnd;

    const ocupado =
      disponibilidad.agendas.length > 0 &&
      disponibilidad.agendas.every((rangos) =>
        rangos.some((rango) => inicio < rango.end && rango.start < fin),
      );

    const horarioPasado =
      fecha === fechaActual &&
      inicio <= ahora.getHours() * 60 + ahora.getMinutes();

    return {
      ...slot,
      disabled:
        slot.disabled || horarioPasado || fin > limiteHorario || ocupado,
    };
  });
}

export function usePublicBooking(service) {
  // Conservamos los próximos días como referencia inicial.
  // Este arreglo ya no determina el límite de agendamiento.
  const days = useMemo(
    () => nextDays(21).filter((date) => date.getDay() !== 0),
    [],
  );

  const [date, setDate] = useState(() => bookingDateKey(days[0]));

  const [time, setTime] = useState(null);
  const [period, setPeriod] = useState("Todo");
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const [availability, setAvailability] = useState({
    date: "",
    status: "loading",
    agendas: [],
    jornada: null,
  });

  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);

  const submitting = useRef(false);

  // La fecha seleccionada ya no depende del arreglo days.
  const selectedDate = useMemo(() => fechaLocal(date), [date]);

  const duration = serviceDuration(service);

  const availabilityStatus =
    availability.date === date ? availability.status : "loading";

  // Actualizar la hora cada minuto.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);

    return () => clearInterval(timer);
  }, []);

  // Consultar disponibilidad de la fecha seleccionada.
  useEffect(() => {
    const controller = new AbortController();

    setAvailability({
      date,
      status: "loading",
      agendas: [],
      jornada: null,
    });

    async function load() {
      try {
        const resultado = await consultarAgenda(date, controller.signal);

        if (!controller.signal.aborted) {
          setAvailability(resultado);
        }
      } catch {
        if (!controller.signal.aborted) {
          setAvailability({
            date,
            status: "error",
            agendas: [],
            jornada: null,
          });
        }
      }
    }

    load();

    return () => controller.abort();
  }, [date, retry]);

  // Horarios correspondientes a la fecha seleccionada.
  const slots = useMemo(
    () => calcularHorarios(date, availability, duration, now),
    [date, availability, duration, now],
  );

  const selectedSlot =
    slots.find((slot) => slot.label === time && !slot.disabled) || null;

  const filteredSlots = slots.filter(
    (slot) => !slot.disabled && (period === "Todo" || slot.period === period),
  );

  // Función utilizada por el buscador de fechas libres.
  async function consultarDisponibilidadFecha(fecha, { signal } = {}) {
    const fechaSeleccionada = fechaLocal(fecha);
    const ahora = new Date();

    if (fecha < bookingDateKey(ahora) || fechaSeleccionada.getDay() === 0) {
      return [];
    }

    const disponibilidad = await consultarAgenda(fecha, signal);

    return calcularHorarios(fecha, disponibilidad, duration, new Date());
  }

  function chooseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;

    const fechaSeleccionada = fechaLocal(value);

    // Validar que la fecha exista y no sea pasada.
    if (
      bookingDateKey(fechaSeleccionada) !== value ||
      value < bookingDateKey(new Date())
    ) {
      return;
    }

    setDate(value);
    setTime(null);
    setPeriod("Todo");
    setError("");
  }

  function chooseTime(value) {
    setTime(value);
    setError("");
  }

  function choosePeriod(value) {
    setPeriod(value);
  }

  async function submit({ name, phone }) {
    if (submitting.current || !service || !selectedSlot) {
      return null;
    }

    submitting.current = true;
    setBooking(true);
    setError("");

    try {
      const response = await publicApiFetch("/api/public/citas/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre: name.trim(),
          telefono: phone.trim(),
          servicio_id: service.id,
          fecha: date,
          hora_inicio: time,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 409) {
          setTime(null);
          setRetry((value) => value + 1);

          setError(
            "Ese horario acaba de ocuparse. Por favor, elige otro horario disponible.",
          );

          return { conflict: true };
        }

        setError(
          typeof data?.detail === "string"
            ? data.detail
            : "No pudimos registrar tu cita. Revisa tus datos e intenta de nuevo, o escríbenos por WhatsApp.",
        );

        return null;
      }

      const serviceName = service.name || service.nombre;

      const dateLabel = selectedDate.toLocaleDateString("es-MX", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      const text =
        `Hola, soy ${name.trim()}. ` +
        `Quiero confirmar mi cita de ${serviceName} ` +
        `en ${CLINIC.name} el ${dateLabel} ` +
        `a las ${time}. Mi WhatsApp es ${phone.trim()}.`;

      const whatsapp =
        `https://wa.me/${CLINIC.whatsapp}` +
        `?text=${encodeURIComponent(text)}`;

      const result = {
        name: name.trim(),
        service: serviceName,
        date: dateLabel,
        time,
        price: service.price ?? service.precio,
        whatsapp,
      };

      setConfirmation(result);

      return result;
    } catch {
      setError(
        "No pudimos conectar con la clínica. Tus datos siguen aquí para que puedas intentarlo de nuevo.",
      );

      return null;
    } finally {
      submitting.current = false;
      setBooking(false);
    }
  }

  function startAgain() {
    setConfirmation(null);
    setTime(null);
    setError("");
    setRetry((value) => value + 1);
  }

  return {
    days,
    date,
    selectedDate,
    selectedSlot,
    slots,
    filteredSlots,
    period,
    availabilityStatus,
    booking,
    error,
    confirmation,
    duration,
    chooseDate,
    chooseTime,
    choosePeriod,
    consultarDisponibilidadFecha,
    clearTime: () => setTime(null),
    retryAvailability: () => setRetry((value) => value + 1),
    submit,
    startAgain,
  };
}
