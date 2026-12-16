import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

let modalesAbiertos = 0;
let desplazamientoAnterior = 0;
let estilosAnteriores = null;

// El diálogo nativo se dibuja por encima de la página y mantiene el foco dentro.
// El portal evita que overflow o transform de un padre recorten el formulario.
export function PortalModal({
    children,
    onClose,
    ocupado = false,
    className = "",
    etiqueta = "Diálogo",
}) {
    const dialogoRef = useRef(null);

    useLayoutEffect(() => {
        const dialogo = dialogoRef.current;
        if (!dialogo) return;

        if (!dialogo.open) dialogo.showModal();

        if (modalesAbiertos === 0) {
            desplazamientoAnterior = window.scrollY;
            estilosAnteriores = {
                overflow: document.body.style.overflow,
                position: document.body.style.position,
                top: document.body.style.top,
                width: document.body.style.width,
            };
            document.body.style.overflow = "hidden";
            document.body.style.position = "fixed";
            document.body.style.top = `-${desplazamientoAnterior}px`;
            document.body.style.width = "100%";
            document.body.classList.add("fisionerv-con-modal");
        }
        modalesAbiertos += 1;

        return () => {
            if (dialogo.open) dialogo.close();
            modalesAbiertos -= 1;

            if (modalesAbiertos === 0) {
                document.body.style.overflow = estilosAnteriores?.overflow || "";
                document.body.style.position = estilosAnteriores?.position || "";
                document.body.style.top = estilosAnteriores?.top || "";
                document.body.style.width = estilosAnteriores?.width || "";
                document.body.classList.remove("fisionerv-con-modal");
                window.scrollTo(0, desplazamientoAnterior);
                estilosAnteriores = null;
            }
        };
    }, []);

    if (typeof document === "undefined") return null;

    return createPortal(
        <dialog
            ref={dialogoRef}
            aria-label={etiqueta}
            aria-modal="true"
            aria-busy={ocupado || undefined}
            className={`fisionerv-modal ${className}`}
            onCancel={(evento) => {
                evento.preventDefault();
                if (!ocupado) onClose?.();
            }}
        >
            {children}
        </dialog>,
        document.body,
    );
}
