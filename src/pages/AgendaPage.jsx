import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, HeartHandshake, Info, LoaderCircle, MapPin, Phone, RefreshCw, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { WhatsAppIcon } from "../components/ui/WhatsAppIcon";
import { usePublicContent } from "../shared/PublicContent";
import { bookingDateKey, usePublicBooking } from "../shared/usePublicBooking";
import { CLINIC } from "../shared/clinicData";
import "./agenda.css";

const money = (value) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 }).format(Number(value || 0));
const longDate = (date) => date.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const stepLabels = ["Tu servicio", "Fecha y hora", "Tus datos"];

function validPhone(value) {
  if (!/^[+\d\s().-]+$/.test(value)) return false;
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("52")) digits = digits.slice(2);
  else if (digits.length === 13 && digits.startsWith("521")) digits = digits.slice(3);
  return /^\d{10}$/.test(digits);
}

function fechaLocal(clave) {
  const [anio, mes, dia] = clave.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function sumarDias(fecha, cantidad) {
  const nueva = new Date(fecha);
  nueva.setDate(nueva.getDate() + cantidad);
  return nueva;
}

function fechasDelMes(mes, fechaMinima) {
  const inicio = fechaLocal(`${mes}-01`);
  const cantidad = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0).getDate();
  return Array.from({ length: cantidad }, (_, i) => sumarDias(inicio, i))
    .filter((fecha) => bookingDateKey(fecha) >= fechaMinima);
}

function CalendarioPersonalizado({ booking, servicioId, fechaMinima, elegirFecha }) {
  const [mes, setMes] = useState(booking.date.slice(0, 7));
  const [vista, setVista] = useState(false);
  const [anio, setAnio] = useState(Number(mes.slice(0, 4)));
  const [soloLibres, setSoloLibres] = useState(false);
  const [revision, setRevision] = useState(0);
  const [consulta, setConsulta] = useState({ clave: '', datos: {}, cargando: true, error: false });
  const consultar = useRef(booking.consultarDisponibilidadFecha);
  useEffect(() => { consultar.current = booking.consultarDisponibilidadFecha; }, [booking.consultarDisponibilidadFecha]);
  const clave = `${servicioId}-${booking.duration}-${mes}-${revision}`;
  const datos = consulta.clave === clave ? consulta.datos : {};
  const cargando = consulta.clave !== clave || consulta.cargando;
  const inicio = fechaLocal(`${mes}-01`);
  const dias = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0).getDate();
  const espacios = inicio.getDay() === 0 ? 0 : inicio.getDay() - 1;
  const libres = Object.keys(datos).filter(d => datos[d] > 0).sort();

  useEffect(() => {
    const controlador = new AbortController();
    const fechas = fechasDelMes(mes, fechaMinima).filter(d => d.getDay() !== 0);
    setConsulta({ clave, datos: {}, cargando: true, error: false });
    async function cargar() {
      const resultados = {};
      let error = false;
      // Tres consultas simultáneas como máximo.
      for (let i = 0; i < fechas.length; i += 3) {
        if (controlador.signal.aborted) return;
        await Promise.all(fechas.slice(i, i + 3).map(async fecha => {
          const dia = bookingDateKey(fecha);
          try {
            const slots = await consultar.current(dia, { signal: controlador.signal });
            resultados[dia] = slots.filter(slot => !slot.disabled).length;
          } catch { error = true; }
        }));
        if (controlador.signal.aborted) return;
        setConsulta({ clave, datos: { ...resultados }, cargando: true, error });
      }
      if (!controlador.signal.aborted) setConsulta({ clave, datos: resultados, cargando: false, error });
    }
    cargar();
    return () => controlador.abort();
  }, [clave, mes, fechaMinima]);

  function moverMes(cantidad) {
    const nuevo = fechaLocal(`${mes}-01`);
    nuevo.setMonth(nuevo.getMonth() + cantidad);
    const valor = bookingDateKey(nuevo).slice(0, 7);
    if (valor >= fechaMinima.slice(0, 7)) setMes(valor);
  }

  const estiloBoton = { border: '1px solid #dce7ec', borderRadius: 10, padding: '10px 8px', background: '#fff', color: '#174b69', cursor: 'pointer', font: 'inherit' };
  return <div style={{ border: '1px solid #dce7ec', borderRadius: 18, padding: 'clamp(10px, 2vw, 20px)', marginBottom: 24 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <button type="button" className="pub-icon-button" aria-label="Mes anterior" disabled={mes <= fechaMinima.slice(0, 7)} onClick={() => moverMes(-1)}><ChevronLeft size={18} /></button>
      <button type="button" style={{ ...estiloBoton, border: 0, fontWeight: 700, textTransform: 'capitalize' }} aria-expanded={vista} onClick={() => { setAnio(inicio.getFullYear()); setVista(!vista); }}>{inicio.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })} ▾</button>
      <button type="button" className="pub-icon-button" aria-label="Mes siguiente" onClick={() => moverMes(1)}><ChevronRight size={18} /></button>
    </div>
    {vista ? <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0' }}>
        <button type="button" className="pub-icon-button" aria-label="Año anterior" disabled={anio <= Number(fechaMinima.slice(0, 4))} onClick={() => setAnio(a => a - 1)}><ChevronLeft size={18} /></button>
        <strong>{anio}</strong>
        <button type="button" className="pub-icon-button" aria-label="Año siguiente" onClick={() => setAnio(a => a + 1)}><ChevronRight size={18} /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        {Array.from({ length: 12 }, (_, i) => { const valor = `${anio}-${String(i + 1).padStart(2, '0')}`; return <button type="button" key={valor} disabled={valor < fechaMinima.slice(0, 7)} style={{ ...estiloBoton, opacity: valor < fechaMinima.slice(0, 7) ? .35 : 1, background: valor === mes ? '#e5f2fa' : '#fff' }} onClick={() => { setMes(valor); setVista(false); }}>{new Date(anio, i, 1).toLocaleDateString('es-MX', { month: 'short' })}</button>; })}
      </div>
    </> : <>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, margin: '16px 0', fontSize: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={soloLibres} onChange={e => setSoloLibres(e.target.checked)} /> Solo fechas libres</label>
        <button type="button" className="pub-text-link" onClick={() => setRevision(r => r + 1)}><RefreshCw size={14} /> Actualizar</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 4, textAlign: 'center' }}>
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => <small key={d} style={{ color: '#64748b', padding: '6px 0' }}>{d}</small>)}
        {Array.from({ length: espacios }, (_, i) => <span key={`espacio-${i}`} />)}
        {Array.from({ length: dias }, (_, i) => i + 1)
          .filter(numero => new Date(inicio.getFullYear(), inicio.getMonth(), numero).getDay() !== 0)
          .map(numero => {
            const dia = `${mes}-${String(numero).padStart(2, '0')}`;
            const cerrado = dia < fechaMinima;
            const cantidad = datos[dia];
            const seleccionado = booking.date === dia;
            const disponible = !cerrado && cantidad > 0;
            const pendiente = !cerrado && cantidad === undefined;
            const oculto = soloLibres && !disponible && !pendiente;
            return <button type="button" key={dia} disabled={!disponible} aria-pressed={seleccionado} aria-label={`${longDate(fechaLocal(dia))}: ${disponible ? cantidad + ' horarios libres' : pendiente ? 'disponibilidad sin confirmar' : 'sin disponibilidad'}`} onClick={() => elegirFecha(dia)} style={{ ...estiloBoton, minWidth: 0, minHeight: 54, padding: '6px 1px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, visibility: oculto ? 'hidden' : 'visible', background: seleccionado && disponible ? '#0878bf' : disponible ? '#eaf7f2' : '#f5f7f9', color: seleccionado && disponible ? '#fff' : disponible ? '#176b55' : '#8291a0', cursor: disponible ? 'pointer' : 'default' }}><strong style={{ fontSize: 16 }}>{numero}</strong><small style={{ fontSize: 10, whiteSpace: 'nowrap' }}>{disponible ? `${cantidad} libres` : pendiente ? (cargando ? '…' : '?') : '—'}</small></button>;
          })}
      </div>
      <p aria-live="polite" style={{ fontSize: 12, margin: '14px 0', color: '#52677b' }}>{cargando ? 'Consultando disponibilidad del mes…' : consulta.error ? 'Algunas fechas no pudieron consultarse. Pulsa Actualizar.' : `${libres.length} días con horarios disponibles`}</p>
      <button type="button" className="pub-button pub-button-white" disabled={cargando || consulta.error || !libres.length} onClick={() => elegirFecha(libres[0])}><CalendarDays size={16} /> Primera fecha libre del mes</button>
    </>}
  </div>;
}

export default function AgendaPage() {
  const { services: availableServices, loadingServices, servicesError, reloadServices } = usePublicContent();
  const services = useMemo(() => {
    const initialVisit = (item) => /valoraci[oó]n inicial/i.test(item.name || item.nombre || "");
    return [...availableServices].sort((a, b) => Number(initialVisit(b)) - Number(initialVisit(a)));
  }, [availableServices]);
  const [params] = useSearchParams();
  const [serviceId, setServiceId] = useState(null);
  const service = services.find((item) => String(item.id) === serviceId)
    || services.find((item) => (item.name || item.nombre) === params.get("servicio"))
    || services[0];
  const booking = usePublicBooking(service);
  const [step, setStep] = useState(0);
  const [fechaVista, setFechaVista] = useState(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const flowRef = useRef(null);
  const headingRef = useRef(null);
  const successRef = useRef(null);
  const hoy = bookingDateKey(new Date());
  const primeraFecha = booking.days?.[0] ? bookingDateKey(booking.days[0]) : hoy;
  const fechaMinima = primeraFecha > hoy ? primeraFecha : hoy;
  const fechaSolicitada = fechaVista || booking.date || fechaMinima;
  const fechaVisible = fechaSolicitada < fechaMinima ? fechaMinima : fechaSolicitada;
  const fechaConfirmada = booking.date === fechaVisible;
  const canContinue = step === 0 ? Boolean(service) && !loadingServices : fechaConfirmada && Boolean(booking.selectedSlot);

  function elegirFecha(clave) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clave) || clave < fechaMinima) return;
    if (bookingDateKey(fechaLocal(clave)) !== clave) return;
    setFechaVista(clave);
    if (booking.date !== clave) {
      booking.clearTime();
      booking.chooseDate(clave);
    }
  }

  function goToStep(target) {
    if (booking.booking || (target > 0 && (!service || loadingServices)) || (target > 1 && (!fechaConfirmada || !booking.selectedSlot))) return;
    setStep(target);
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      if (window.innerWidth < 900 || flowRef.current?.getBoundingClientRect().top < 100) {
        flowRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      }
    });
  }

  async function confirm(event) {
    event.preventDefault();
    if (booking.booking) return;
    if (!fechaConfirmada || !booking.selectedSlot) { goToStep(1); return; }
    const errors = {};
    if (name.trim().length < 2) errors.name = "Escribe tu nombre completo.";
    if (!validPhone(phone)) errors.phone = "Escribe un número de WhatsApp de 10 dígitos. Puedes incluir +52.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      document.getElementById(errors.name ? "booking-name" : "booking-phone")?.focus();
      return;
    }
    const result = await booking.submit({ name, phone });
    if (result?.conflict) goToStep(1);
    else if (result?.whatsapp) {
      window.open(result.whatsapp, "_blank", "noopener,noreferrer");
      requestAnimationFrame(() => {
        successRef.current?.focus({ preventScroll: true });
        successRef.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      });
    }
  }

  return <section className="pub-booking-page pub-container" id="agenda">
    <div className="pub-booking-intro">
      <span className="pub-eyebrow"><span className="pub-status-dot" />Agenda en línea</span>
      <h1>Un momento para ti.<br /><span>Un paso para sentirte mejor.</span></h1>
      <p>Elige tu atención y encuentra un horario. Nosotros te acompañamos con lo demás.</p>
    </div>

    {booking.confirmation ? <div className="pub-booking-success" ref={successRef} tabIndex={-1}>
      <span className="pub-booking-success-icon"><CheckCircle2 size={42} /></span>
      <span className="pub-eyebrow">Cita registrada</span>
      <h2>¡Listo, {booking.confirmation.name.split(" ")[0]}!</h2>
      <p>Recibimos tu solicitud de cita. Te contactaremos para confirmar los detalles de tu atención.</p>
      <div className="pub-booking-success-details">
        <span><Stethoscope size={18} />{booking.confirmation.service}</span>
        <span><CalendarDays size={18} />{booking.confirmation.date}</span>
        <span><Clock3 size={18} />{booking.confirmation.time} h</span>
      </div>
      <a className="pub-button" href={booking.confirmation.whatsapp} target="_blank" rel="noreferrer"><WhatsAppIcon size={18} />Continuar por WhatsApp<ArrowRight size={17} /></a>
      <p className="pub-booking-success-note">Si WhatsApp no se abrió, puedes continuar con el botón de arriba.</p>
      <div className="pub-booking-success-actions"><Link className="pub-text-link" to="/">Volver al inicio</Link><button className="pub-text-link" onClick={() => { booking.startAgain(); setFechaVista(null); setStep(0); }}>Agendar otra cita<ArrowRight size={15} /></button></div>
    </div> : <div className="pub-booking-layout">
      <div className="pub-booking-flow" ref={flowRef}>
        <nav className="pub-booking-steps" aria-label="Pasos para agendar">
          {stepLabels.map((label, index) => <button
            key={label}
            className={`${index === step ? "is-current" : ""} ${index < step ? "is-complete" : ""}`}
            aria-current={index === step ? "step" : undefined}
            disabled={booking.booking || (index > 0 && (!service || loadingServices)) || (index > 1 && (!fechaConfirmada || !booking.selectedSlot))}
            onClick={() => goToStep(index)}
          ><span>{index < step ? <Check size={15} /> : `0${index + 1}`}</span><strong>{label}</strong></button>)}
        </nav>

        <div className="pub-booking-stage" key={step}>
          <div className="pub-booking-step-heading">
            <span className="pub-booking-step-caption">PASO 0{step + 1} DE 03</span>
            <h2 ref={headingRef} tabIndex={-1}>{["¿Cómo podemos ayudarte?", "Elige tu fecha y horario.", "Ya casi. Cuéntanos de ti."][step]}</h2>
            <p>{["Selecciona el servicio que necesitas para tu recuperación.", "Encuentra un espacio que se adapte a tu día.", "Con estos datos podremos confirmar tu cita contigo."][step]}</p>
          </div>
          {booking.error && <p role="alert" className="pub-message pub-message-error">{booking.error}</p>}

          {step === 0 && <>
            {loadingServices ? <div className="pub-booking-services" aria-label="Cargando servicios" aria-busy="true">{[0, 1, 2, 3].map((index) => <div key={index} className="pub-booking-service-skeleton pub-skeleton" />)}</div>
              : <fieldset className="pub-booking-services"><legend className="sr-only">Selecciona un servicio</legend>{services.map((item) => <label className={`pub-booking-service ${item.id === service?.id ? "is-selected" : ""}`} key={item.id}>
                <input type="radio" name="booking-service" className="pub-booking-radio" checked={item.id === service?.id} onChange={() => { setServiceId(String(item.id)); setFechaVista(null); booking.clearTime(); }} />
                <span className="pub-booking-service-top"><span className="pub-icon-tile"><Stethoscope size={21} /></span><span className="pub-booking-radio-indicator">{item.id === service?.id && <Check size={12} />}</span></span>
                <strong>{item.name || item.nombre}</strong>
                <p>{item.description || item.descripcion || "Atención personalizada para tu recuperación."}</p>
                <span className="pub-booking-service-bottom"><span><Clock3 size={12} />{item.tag || "Atención personalizada"}</span><b>{money(item.price ?? item.precio)}</b></span>
              </label>)}</fieldset>}
            {!loadingServices && !services.length && <div className="pub-empty" role="alert"><p>{servicesError || "No hay servicios disponibles en este momento. Escríbenos para orientarte."}</p>{servicesError && <button className="pub-button pub-button-white" onClick={reloadServices}>Volver a cargar servicios</button>}</div>}
            <div className="pub-booking-hint"><HeartHandshake size={22} /><p><strong>¿Es tu primera visita?</strong> Una valoración inicial nos ayuda a conocer tu caso y diseñar tu plan.</p></div>
          </>}

          {step === 1 && <>
            <div className="pub-booking-date-header">
              <h3><CalendarDays size={17} />Selecciona una fecha</h3>
            </div>
            <CalendarioPersonalizado booking={booking} servicioId={service?.id} fechaMinima={fechaMinima} elegirFecha={elegirFecha} />
            <div className="pub-booking-hours-header"><h3><Clock3 size={17} />Elige tu horario</h3><div className="pub-booking-periods" role="group" aria-label="Filtrar horarios">{["Todo", "Mañana", "Tarde", "Noche"].map((period) => <button key={period} aria-pressed={booking.period === period} className={booking.period === period ? "is-selected" : ""} onClick={() => booking.choosePeriod(period)}>{period === "Todo" ? "Todos" : period}</button>)}</div></div>
            {!fechaConfirmada ? <p role="alert" className="pub-message pub-message-error">No se pudo seleccionar esta fecha. Intenta elegir otro día.</p> : booking.availabilityStatus === "loading" ? <div className="pub-booking-slots" aria-label="Consultando disponibilidad" aria-busy="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((index) => <div key={index} className="pub-booking-slot-skeleton pub-skeleton" />)}</div>
              : booking.availabilityStatus === "error" ? <div className="pub-booking-availability-error" role="alert"><Info size={24} /><h4>No pudimos consultar los horarios.</h4><p>Vuelve a intentarlo para ver la disponibilidad de este día.</p><button className="pub-text-link" onClick={booking.retryAvailability}><RefreshCw size={15} />Volver a consultar</button></div>
                : <><div className="pub-booking-slots">{booking.filteredSlots.map((slot) => <button key={slot.label} className={booking.selectedSlot?.label === slot.label ? "is-selected" : ""} aria-label={slot.label} aria-pressed={booking.selectedSlot?.label === slot.label} onClick={() => booking.chooseTime(slot.label)}>{slot.label}{booking.selectedSlot?.label === slot.label && <Check size={14} />}</button>)}</div><p className="pub-booking-availability-note" aria-live="polite">
                </p></>}
          </>}

          {step === 2 && <>
            <div className="pub-booking-mobile-review">
              <div><span>Tu cita</span><button type="button" disabled={booking.booking} onClick={() => goToStep(1)}>Editar</button></div>
              <strong>{service?.name || service?.nombre}</strong>
              <p><CalendarDays size={14} />{longDate(booking.selectedDate)} · {booking.selectedSlot?.label} h</p>
              <b>{money(service?.price ?? service?.precio)} <small>MXN</small></b>
            </div>
            <form id="public-booking-form" onSubmit={confirm} noValidate>
              <fieldset disabled={booking.booking}>
                <div className="pub-field">
                  <label htmlFor="booking-name">Nombre completo</label>
                  <div className="pub-booking-input"><UserRound size={18} /><input id="booking-name" name="name" autoComplete="name" placeholder="¿Cómo te llamas?" value={name} maxLength={150} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "booking-name-error" : undefined} onChange={(event) => { setName(event.target.value); setFieldErrors((previous) => ({ ...previous, name: "" })); }} /></div>
                  {fieldErrors.name && <span className="pub-booking-field-error" id="booking-name-error">{fieldErrors.name}</span>}
                </div>
                <div className="pub-field">
                  <label htmlFor="booking-phone">Tu WhatsApp</label>
                  <div className="pub-booking-input"><Phone size={18} /><input id="booking-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="271 123 4567" value={phone} maxLength={20} aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? "booking-phone-error" : "booking-phone-hint"} onChange={(event) => { setPhone(event.target.value); setFieldErrors((previous) => ({ ...previous, phone: "" })); }} /></div>
                  {fieldErrors.phone ? <span className="pub-booking-field-error" id="booking-phone-error">{fieldErrors.phone}</span> : <span className="pub-booking-field-hint" id="booking-phone-hint">10 dígitos. También puedes incluir +52.</span>}
                </div>
              </fieldset>
              <div className="pub-booking-confirm-note"><ShieldCheck size={22} /><div><strong>Todo listo para dar el primer paso.</strong><p>Al confirmar registraremos tu cita y abriremos WhatsApp para coordinar los detalles contigo.</p></div></div>
            </form>
          </>}
        </div>

        <div className="pub-booking-flow-footer">
          {step > 0 ? <button className="pub-text-link" disabled={booking.booking} onClick={() => goToStep(step - 1)}><ArrowLeft size={15} />Atrás</button> : <span><ShieldCheck size={14} />Atención con enfoque humano</span>}
          {step < 2 ? <button key="booking-next" className="pub-button" type="button" disabled={!canContinue} onClick={(event) => { event.preventDefault(); goToStep(step + 1); }}>{step === 0 ? "Elegir fecha y hora" : "Continuar con mis datos"}<ArrowRight size={17} /></button>
            : <button key="booking-confirm" className="pub-button" type="submit" form="public-booking-form" disabled={booking.booking} aria-busy={booking.booking}>{booking.booking ? <><LoaderCircle size={17} className="animate-spin" />Registrando…</> : <>Confirmar mi cita<ArrowRight size={17} /></>}</button>}
        </div>
      </div>

      <aside className="pub-booking-sidebar" aria-label="Resumen de tu cita">
        <div className="pub-booking-summary">
          <span className="pub-eyebrow">Tu próximo paso</span><h2>Un espacio para<br /><span>tu bienestar.</span></h2>
          <div className="pub-booking-clinician"><span className="pub-booking-avatar"><Stethoscope size={23} /></span><div><strong>Atención especializada</strong><span>Fisioterapia y rehabilitación</span></div></div>
          <div className="pub-booking-summary-service"><div><span>Tu servicio</span>{step > 0 && <button disabled={booking.booking} onClick={() => goToStep(0)}>Cambiar</button>}</div><h3>{service?.name || service?.nombre || "Selecciona tu servicio"}</h3>{service?.tag && <p><Clock3 size={13} />{service.tag}</p>}</div>
          <dl className="pub-booking-summary-details">
            <div><CalendarDays size={17} /><div><dt>Fecha</dt><dd>{step > 0 || booking.selectedSlot ? longDate(fechaLocal(fechaVisible)) : "Por elegir"}</dd></div>{step === 2 && <button disabled={booking.booking} onClick={() => goToStep(1)} aria-label="Cambiar fecha y horario">Editar</button>}</div>
            <div><Clock3 size={17} /><div><dt>Horario</dt><dd>{booking.selectedSlot ? `${booking.selectedSlot.label} h` : "Por elegir"}</dd></div></div>
            <div><MapPin size={17} /><div><dt>Ubicación</dt><dd>{CLINIC.address}</dd></div></div>
          </dl>
          <div className="pub-booking-total"><span>Costo del servicio</span><strong>{service ? money(service.price ?? service.precio) : "—"}<small>MXN</small></strong></div>
          <p className="pub-booking-no-charge"><ShieldCheck size={13} />El registro en línea no realiza ningún cobro.</p>
        </div>
        <a className="pub-booking-help" href={`https://wa.me/${CLINIC.whatsapp}`} target="_blank" rel="noreferrer"><span className="pub-icon-circle"><WhatsAppIcon size={21} /></span><div><strong>¿Te ayudamos a elegir?</strong><span>Escríbenos por WhatsApp<ArrowRight size={13} /></span></div></a>
      </aside>
    </div>}
    <p className="pub-booking-bottom-note"><HeartHandshake size={16} />Cada recuperación comienza con una conversación. Gracias por confiar en FisioNerv.</p>
  </section>;
}
