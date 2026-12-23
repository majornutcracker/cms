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
  preview,
}: {
  preview: PromotionPreviewState;
}) {
  const { PromotionDialog } = canvasConfig();
  // As a visitor, without those past their last day; while editing, all of them (to be able to see them)
  const elements = preview.play
    ? preview.elements.filter((e) => !isExpired(e, config().timeZone))
    : preview.elements;
  if (!PromotionDialog || !elements.length) return null;
  return (
    <PromotionDialog
      // Again: starts over at the chosen element
      key={preview.openCount}
      open={preview.open}
      initial={preview.initial}
      indicator={preview.indicator}
      automatic={preview.play && preview.automatic}
      onClose={() => window.parent.editor!.closePromotionPreview()}
      elements={elements}
    />
  );
}
