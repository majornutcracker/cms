/**
 * The site's own settings in the side panel: the header and the footer (`Region`) and each menu
 * button (`Widget`). Built with the panel's pieces, so they need no styles of their own.
 */
import {
  ButtonEditor,
  SidePanel,
  TextField,
} from "@majornutcracker/cms/editor/panel";

export function RegionSettings({
  docId,
  region,
}: {
  docId: string;
  region: "header" | "footer";
}) {
  const name = region === "header" ? "Encabezado" : "Pie de página";
  return (
    <SidePanel label={name}>
      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">{name}</h2>
        {region === "header" ? (
          <>
            <TextField docId={docId} path="nombre" label="Nombre" />
            <p className="text-xs text-panel-gray">
              Para cambiar un botón del menú, selecciónalo en la página.
            </p>
          </>
        ) : (
          <>
            <TextField docId={docId} path="pie.texto" label="Texto" />
            <TextField
              docId={docId}
              path="pie.derechos"
              label="Derechos (después de «© año»)"
            />
          </>
        )}
      </div>
    </SidePanel>
  );
}

export function WidgetSettings({
  docId,
  widget,
}: {
  docId: string;
  widget: string;
  type: string;
}) {
  return (
    <SidePanel label="Botón del menú">
      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Botón del menú</h2>
        <ButtonEditor
          docId={docId}
          path={widget}
          types={["pagina", "externo"]}
        />
      </div>
    </SidePanel>
  );
}
