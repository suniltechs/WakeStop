import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import {
  getActiveTrip,
  setWidgetStopConfirmTripId,
} from '../services/storage';
import { stopTrip } from '../services/tracking';
import { loadCommuteWidgetState } from '../services/widget';
import { renderCommuteWidget } from './CommuteWidget';
import {
  WIDGET_CANCEL_STOP_ACTION,
  WIDGET_CONFIRM_STOP_ACTION,
  WIDGET_STOP_ACTION,
} from './tripWidgetModel';

// Stop takes two taps (Stop, then Yes, stop) so a stray tap on the home screen
// never cancels an alarm. Dismissing an alarm that is already ringing is
// immediate, like the notification's Dismiss button. Every action carries the
// trip id so a stale widget can never stop a newer trip.
async function handleClick(
  clickAction: string | undefined,
  clickActionData: Record<string, unknown> | undefined,
): Promise<void> {
  const trip = await getActiveTrip();
  const tripId = clickActionData?.tripId;
  const forActiveTrip = trip !== null && tripId === trip.id;

  if (clickAction === WIDGET_STOP_ACTION) {
    if (!forActiveTrip) return;
    if (trip.status === 'ringing') {
      await stopTrip();
      await setWidgetStopConfirmTripId(null);
    } else {
      await setWidgetStopConfirmTripId(trip.id);
    }
  } else if (clickAction === WIDGET_CONFIRM_STOP_ACTION) {
    if (forActiveTrip) await stopTrip();
    await setWidgetStopConfirmTripId(null);
  } else if (clickAction === WIDGET_CANCEL_STOP_ACTION) {
    await setWidgetStopConfirmTripId(null);
  }
}

// Runs headless when Android adds, resizes, or periodically updates the
// widget, and for taps on its Stop buttons. Start buttons open the app through
// deep links and never reach this handler.
export async function widgetTaskHandler({
  widgetAction,
  widgetInfo,
  clickAction,
  clickActionData,
  renderWidget,
}: WidgetTaskHandlerProps): Promise<void> {
  if (widgetAction === 'WIDGET_DELETED') return;

  if (widgetAction === 'WIDGET_CLICK') {
    await handleClick(clickAction, clickActionData).catch(() => undefined);
  }
  renderWidget(
    renderCommuteWidget(await loadCommuteWidgetState(), widgetInfo),
  );
}
