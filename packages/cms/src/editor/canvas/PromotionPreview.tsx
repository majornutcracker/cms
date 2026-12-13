/**
 * Preview of the promotion (Avisos tab): the popup over the home page, as a visitor will see it, with
 * what is being edited. The site paints it (`PromotionDialog` of the canvas entry). Its buttons and
 * links are the site's (they do not navigate: the canvas does not let anyone leave the page).
 *
 * While an element is edited, the popup stays on it (without moving on); «Ver como un visitante» opens
 * it from the first one, moving on by itself if enabled and without the expired elements.
 */
import { isExpired } from "../../schema/promotion.ts";
import type { PromotionPreviewState } from "../bridge.ts";
import { config } from "../config.ts";
import { canvasConfig } from "./canvas-config.ts";

export function PromotionPreview({
  previa,
}: {
  previa: PromotionPreviewState;
}) {
  const { PromotionDialog } = canvasConfig();
  // As a visitor, without those past their last day; while editing, all of them (to be able to see them)
  const elementos = previa.reproducir
    ? previa.elementos.filter((e) => !isExpired(e, config().timeZone))
    : previa.elementos;
  if (!elementos.length) return null;
  return (
    <PromotionDialog
      // Again: starts over at the chosen element
      key={previa.vez}
      open={previa.abierta}
      initial={previa.inicial}
      indicator={previa.indicador}
      automatic={previa.reproducir && previa.automatico}
      onClose={() => window.parent.editor!.cerrarPromocionPrevia()}
      elements={elementos}
    />
  );
}
