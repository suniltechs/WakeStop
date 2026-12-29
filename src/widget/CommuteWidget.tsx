'use no memo';
// Widgets are rendered to native views from plain function output, so this
// file must not be transformed by the React Compiler or use hooks.

import {
  FlexWidget,
  ImageWidget,
  TextWidget,
  type ColorProp,
  type HexColor,
  type WidgetInfo,
} from 'react-native-android-widget';

import type {
  ActiveTrip,
  CommuteLegs,
  CommutePeriod,
  SavedRoute,
} from '../types';
import { periodLabel } from '../utils/commute';
import { formatDistance, tripProgress } from '../utils/distance';
import {
  buildOpenSavedUrl,
  buildStartLegUrl,
} from '../utils/launchAction';
import {
  describeTripForWidget,
  type TripWidgetTone,
  WIDGET_CANCEL_STOP_ACTION,
  WIDGET_CONFIRM_STOP_ACTION,
  WIDGET_STOP_ACTION,
  type WidgetSize,
  widgetSizeForHeight,
} from './tripWidgetModel';

const LOGO = require('../../assets/widget-logo.png') as number;

export type CommuteWidgetState =
  | { kind: 'empty' }
  | {
      kind: 'commute';
      route: SavedRoute;
      legs: CommuteLegs;
      current: CommutePeriod;
    }
  | { kind: 'trip'; trip: ActiveTrip; confirmingStop: boolean };

type Palette = {
  background: ColorProp;
  ink: HexColor;
  muted: HexColor;
  button: ColorProp;
  buttonInk: HexColor;
  buttonMuted: HexColor;
  accent: ColorProp;
  accentText: HexColor;
  accentInk: HexColor;
  accentMuted: HexColor;
  showLogo: boolean;
};

const LIGHT: Palette = {
  background: '#FFFFFF',
  ink: '#14213D',
  muted: '#5A6378',
  button: '#EDEEF1',
  buttonInk: '#14213D',
  buttonMuted: '#5A6378',
  accent: '#FCA311',
  // Darker than the brand orange so small text passes contrast on white.
  accentText: '#8F5600',
  accentInk: '#000000',
  accentMuted: '#3D2800',
  showLogo: true,
};

const DARK: Palette = {
  background: '#14213D',
  ink: '#FFFFFF',
  muted: '#BFC4CE',
  button: '#24324F',
  buttonInk: '#FFFFFF',
  buttonMuted: '#BFC4CE',
  accent: '#FCA311',
  accentText: '#FCA311',
  accentInk: '#000000',
  accentMuted: '#3D2800',
  showLogo: true,
};

// A ringing alarm turns the whole card orange in both themes so it stands
// out on the home screen. The orange logo would vanish on it, so it is hidden.
const RINGING: Palette = {
  background: '#FCA311',
  ink: '#000000',
  muted: '#3D2800',
  button: '#FFFFFF',
  buttonInk: '#000000',
  buttonMuted: '#3D2800',
  accent: '#000000',
  accentText: '#000000',
  accentInk: '#FCA311',
  accentMuted: '#FCA311',
  showLogo: false,
};

function rootStyle(palette: Palette, size: WidgetSize) {
  return {
    width: 'match_parent',
    height: 'match_parent',
    flexDirection: 'column',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: size === 'compact' ? 12 : 14,
    backgroundColor: palette.background,
  } as const;
}

function Brand({
  palette,
  logoSize = 20,
  fontSize = 13,
}: {
  palette: Palette;
  logoSize?: number;
  fontSize?: number;
}) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
      {palette.showLogo ? (
        <ImageWidget
          image={LOGO}
          imageWidth={logoSize}
          imageHeight={logoSize}
          style={{ marginRight: 8 }}
        />
      ) : null}
      <TextWidget
        text="WakeStop"
        style={{ color: palette.ink, fontSize, fontWeight: '900' }}
      />
    </FlexWidget>
  );
}

function StatusPill({
  palette,
  tone,
  label,
}: {
  palette: Palette;
  tone: TripWidgetTone;
  label: string;
}) {
  const strong = tone === 'armed' || tone === 'ringing';
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 10,
        paddingHorizontal: 9,
        paddingVertical: 3,
        backgroundColor: strong ? palette.accent : palette.button,
      }}
    >
      <TextWidget
        text={`● ${label}`}
        style={{
          color: strong ? palette.accentInk : palette.buttonInk,
          fontSize: 11,
          fontWeight: '900',
          letterSpacing: 0.04,
        }}
      />
    </FlexWidget>
  );
}

function ProgressBar({
  palette,
  progress,
  marginTop = 0,
}: {
  palette: Palette;
  progress: number;
  marginTop?: number;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 6,
        marginTop,
        flexDirection: 'row',
        borderRadius: 3,
        backgroundColor: palette.button,
      }}
    >
      {filled > 0 ? (
        <FlexWidget
          style={{
            flex: filled,
            height: 6,
            borderRadius: 3,
            backgroundColor: palette.accent,
          }}
        />
      ) : null}
      {filled < 100 ? (
        <FlexWidget style={{ flex: 100 - filled, height: 6 }} />
      ) : null}
    </FlexWidget>
  );
}

function ActionButton({
  palette,
  label,
  primary,
  height,
  grow = 1,
  clickAction,
  clickActionData,
  accessibilityLabel,
}: {
  palette: Palette;
  label: string;
  primary: boolean;
  height: number;
  grow?: number;
  clickAction: string;
  clickActionData?: Record<string, unknown>;
  accessibilityLabel: string;
}) {
  return (
    <FlexWidget
      clickAction={clickAction}
      clickActionData={clickActionData}
      accessibilityLabel={accessibilityLabel}
      style={{
        flex: grow,
        height,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        backgroundColor: primary ? palette.accent : palette.button,
      }}
    >
      <TextWidget
        text={label}
        style={{
          color: primary ? palette.accentInk : palette.buttonInk,
          fontSize: height >= 44 ? 14 : 13,
          fontWeight: '900',
        }}
      />
    </FlexWidget>
  );
}

// "3.4 km" in the accent color followed by "to go · from …" in muted text.
function DistanceLine({
  palette,
  distance,
  rest,
}: {
  palette: Palette;
  distance: string;
  rest: string;
}) {
  return (
    <FlexWidget
      style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}
    >
      <TextWidget
        text={distance}
        style={{ color: palette.accentText, fontSize: 14, fontWeight: '900' }}
      />
      <FlexWidget style={{ flex: 1, marginLeft: 4 }}>
        <TextWidget
          text={rest}
          maxLines={1}
          truncate="END"
          style={{ color: palette.muted, fontSize: 12 }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

function TripWidget({
  palette: themePalette,
  trip,
  confirmingStop,
  size,
}: {
  palette: Palette;
  trip: ActiveTrip;
  confirmingStop: boolean;
  size: WidgetSize;
}) {
  const model = describeTripForWidget(trip, confirmingStop);
  const palette = model.tone === 'ringing' ? RINGING : themePalette;
  const confirming = model.actions === 'confirm-stop';
  const ringing = model.tone === 'ringing';
  const showDistance =
    !confirming && model.tone !== 'waiting' && trip.lastDistanceMeters !== null;
  const showBar = !confirming && !ringing;
  const progress =
    model.tone === 'waiting'
      ? 0
      : tripProgress(trip.initialDistanceMeters, trip.lastDistanceMeters);
  const distance = formatDistance(trip.lastDistanceMeters);
  const title = confirming ? model.eyebrow : model.title;
  const eyebrow =
    !confirming && (model.tone === 'armed' || model.tone === 'waiting')
      ? `Rings ${formatDistance(trip.radiusMeters)} before`
      : model.eyebrow;
  const fromText = trip.origin ? `from ${trip.origin.name}` : null;
  const buttonHeight = size === 'tall' ? 44 : 40;

  const buttons = (
    <FlexWidget
      style={{ width: 'match_parent', flexDirection: 'row', flexGap: 8 }}
    >
      {/* Arrays, not fragments: the widget renderer calls each element's
          type as a function, which a fragment is not. */}
      {confirming
        ? [
          <ActionButton
            key="keep"
            palette={palette}
            label="Keep"
            primary={false}
            height={buttonHeight}
            clickAction={WIDGET_CANCEL_STOP_ACTION}
            accessibilityLabel="Keep the trip running"
          />,
          <ActionButton
            key="confirm"
            palette={palette}
            label="Yes, stop"
            primary
            height={buttonHeight}
            clickAction={WIDGET_CONFIRM_STOP_ACTION}
            clickActionData={{ tripId: trip.id }}
            accessibilityLabel={`Stop the trip to ${trip.destination.name}`}
          />,
        ]
        : [
          <ActionButton
            key="open"
            palette={palette}
            label="Open"
            primary={false}
            height={buttonHeight}
            clickAction="OPEN_APP"
            accessibilityLabel="Open WakeStop"
          />,
          <ActionButton
            key="stop"
            palette={palette}
            label={ringing ? 'Dismiss alarm' : 'Stop'}
            primary
            height={buttonHeight}
            grow={ringing ? 2 : 1}
            clickAction={WIDGET_STOP_ACTION}
            clickActionData={{ tripId: trip.id }}
            accessibilityLabel={
              ringing
                ? 'Dismiss the alarm and stop the trip'
                : `Stop the trip to ${trip.destination.name}`
            }
          />,
        ]}
    </FlexWidget>
  );

  if (size === 'compact') {
    return (
      <FlexWidget
        style={{ ...rootStyle(palette, size), justifyContent: 'space-between' }}
      >
        <FlexWidget
          style={{
            width: 'match_parent',
            height: 22,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <StatusPill palette={palette} tone={model.tone} label={model.pill} />
          <FlexWidget style={{ flex: 1, marginHorizontal: 8 }}>
            <TextWidget
              text={title}
              maxLines={1}
              truncate="END"
              style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}
            />
          </FlexWidget>
          {showDistance ? (
            <TextWidget
              text={distance}
              style={{
                color: palette.accentText,
                fontSize: 14,
                fontWeight: '900',
              }}
            />
          ) : null}
        </FlexWidget>
        {showBar ? <ProgressBar palette={palette} progress={progress} /> : null}
        {buttons}
      </FlexWidget>
    );
  }

  const header = (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 22,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <StatusPill palette={palette} tone={model.tone} label={model.pill} />
      <Brand palette={palette} logoSize={18} fontSize={12} />
    </FlexWidget>
  );

  if (size === 'tall') {
    return (
      <FlexWidget
        style={{ ...rootStyle(palette, size), justifyContent: 'space-between' }}
      >
        {header}
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
          {confirming ? null : (
            <TextWidget
              text={eyebrow}
              maxLines={1}
              truncate="END"
              style={{
                color: palette.muted,
                fontSize: 12,
                fontWeight: ringing ? '700' : 'normal',
              }}
            />
          )}
          <TextWidget
            text={title}
            maxLines={2}
            truncate="END"
            style={{
              color: palette.ink,
              fontSize: 19,
              fontWeight: '900',
              marginTop: 4,
            }}
          />
          {showDistance ? (
            <FlexWidget
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                marginTop: 6,
              }}
            >
              <TextWidget
                text={distance}
                style={{
                  color: palette.accentText,
                  fontSize: 28,
                  fontWeight: '900',
                }}
              />
              <TextWidget
                text="to go"
                style={{
                  color: palette.muted,
                  fontSize: 13,
                  marginLeft: 6,
                  marginBottom: 4,
                }}
              />
            </FlexWidget>
          ) : (
            <TextWidget
              text={model.detail}
              maxLines={2}
              truncate="END"
              style={{ color: palette.muted, fontSize: 12, marginTop: 4 }}
            />
          )}
          {showBar ? (
            <ProgressBar palette={palette} progress={progress} marginTop={6} />
          ) : null}
          {showDistance && fromText ? (
            <TextWidget
              text={fromText}
              maxLines={1}
              truncate="END"
              style={{ color: palette.muted, fontSize: 11, marginTop: 4 }}
            />
          ) : null}
        </FlexWidget>
        {buttons}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      style={{ ...rootStyle(palette, size), justifyContent: 'space-between' }}
    >
      {header}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
        {ringing ? (
          <TextWidget
            text={model.eyebrow}
            maxLines={1}
            truncate="END"
            style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}
          />
        ) : null}
        <TextWidget
          text={title}
          maxLines={1}
          truncate="END"
          style={{
            color: palette.ink,
            fontSize: ringing ? 18 : 17,
            fontWeight: '900',
          }}
        />
        {showDistance ? (
          <DistanceLine
            palette={palette}
            distance={distance}
            rest={fromText ? `to go · ${fromText}` : 'to go'}
          />
        ) : (
          <TextWidget
            text={model.detail}
            maxLines={1}
            truncate="END"
            style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}
          />
        )}
        {showBar ? (
          <ProgressBar palette={palette} progress={progress} marginTop={6} />
        ) : null}
      </FlexWidget>
      {buttons}
    </FlexWidget>
  );
}

function LegButton({
  palette,
  routeId,
  period,
  from,
  to,
  highlighted,
  size,
}: {
  palette: Palette;
  routeId: string;
  period: CommutePeriod;
  from: string;
  to: string;
  highlighted: boolean;
  size: WidgetSize;
}) {
  const tall = size === 'tall';
  const ink = highlighted ? palette.accentInk : palette.buttonInk;
  const sub = highlighted ? palette.accentMuted : palette.buttonMuted;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: buildStartLegUrl(routeId, period) }}
      accessibilityLabel={`Start ${periodLabel(period)} trip from ${from} to ${to}`}
      style={{
        width: 'match_parent',
        height: tall ? 72 : 56,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: tall ? 16 : 14,
        paddingHorizontal: tall ? 14 : 12,
        backgroundColor: highlighted ? palette.accent : palette.button,
      }}
    >
      <TextWidget
        text={periodLabel(period)}
        style={{
          color: ink,
          fontSize: tall ? 14 : 13,
          fontWeight: '900',
          marginRight: tall ? 12 : 10,
        }}
      />
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <TextWidget
          text={`from ${from}`}
          maxLines={1}
          truncate="END"
          style={{ color: sub, fontSize: tall ? 12 : 11 }}
        />
        <TextWidget
          text={to}
          maxLines={tall ? 2 : 1}
          truncate="END"
          style={{
            color: ink,
            fontSize: tall ? 15 : 14,
            fontWeight: '800',
            marginTop: tall ? 2 : 0,
          }}
        />
      </FlexWidget>
      <TextWidget
        text={highlighted ? 'Now →' : 'Start →'}
        style={{ color: ink, fontSize: 12, fontWeight: '900', marginLeft: 8 }}
      />
    </FlexWidget>
  );
}

function CommuteLegsWidget({
  palette,
  route,
  legs,
  current,
  size,
}: {
  palette: Palette;
  route: SavedRoute;
  legs: CommuteLegs;
  current: CommutePeriod;
  size: WidgetSize;
}) {
  // A compact widget only has room for the leg suggested right now.
  const periods: CommutePeriod[] =
    size === 'compact' ? [current] : ['am', 'pm'];
  return (
    <FlexWidget
      style={{
        ...rootStyle(palette, size),
        flexGap: size === 'tall' ? 10 : 8,
        justifyContent: size === 'compact' ? 'space-between' : 'flex-start',
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 22,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <ImageWidget
          image={LOGO}
          imageWidth={20}
          imageHeight={20}
          style={{ marginRight: 8 }}
        />
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget
            text={route.label}
            maxLines={1}
            truncate="END"
            style={{
              color: palette.ink,
              fontSize: size === 'tall' ? 15 : 14,
              fontWeight: '900',
            }}
          />
        </FlexWidget>
        <TextWidget
          text={`${formatDistance(route.radiusMeters)} alarm`}
          style={{
            color: palette.muted,
            fontSize: 11,
            fontWeight: '500',
            marginLeft: 8,
          }}
        />
      </FlexWidget>
      {periods.map((period) => (
        <LegButton
          key={period}
          palette={palette}
          routeId={route.id}
          period={period}
          from={legs[period].from.name}
          to={legs[period].to.name}
          highlighted={period === current}
          size={size}
        />
      ))}
      {size === 'tall' ? (
        <TextWidget
          text="Tap a trip to arm the alarm"
          style={{
            width: 'match_parent',
            color: palette.muted,
            fontSize: 12,
            textAlign: 'center',
          }}
        />
      ) : null}
    </FlexWidget>
  );
}

function SetupButton({
  palette,
  height,
}: {
  palette: Palette;
  height: number;
}) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: buildOpenSavedUrl() }}
      accessibilityLabel="Set up a commute in WakeStop"
      style={{
        width: 'match_parent',
        height,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        backgroundColor: palette.accent,
      }}
    >
      <TextWidget
        text="Set up commute →"
        style={{
          color: palette.accentInk,
          fontSize: height >= 44 ? 14 : 13,
          fontWeight: '900',
        }}
      />
    </FlexWidget>
  );
}

function LogoBadge({
  palette,
  diameter,
  logoSize,
}: {
  palette: Palette;
  diameter: number;
  logoSize: number;
}) {
  return (
    <FlexWidget
      style={{
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.button,
      }}
    >
      <ImageWidget image={LOGO} imageWidth={logoSize} imageHeight={logoSize} />
    </FlexWidget>
  );
}

function EmptyWidget({
  palette,
  size,
}: {
  palette: Palette;
  size: WidgetSize;
}) {
  const body = 'Save your AM/PM route once, then start it from here in one tap.';
  const root = {
    ...rootStyle(palette, size),
    justifyContent: 'space-between',
  } as const;

  if (size === 'compact') {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: buildOpenSavedUrl() }}
        accessibilityLabel="Set up a commute in WakeStop"
        style={root}
      >
        <FlexWidget
          style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}
        >
          <LogoBadge palette={palette} diameter={36} logoSize={24} />
          <FlexWidget style={{ flex: 1, flexDirection: 'column', marginLeft: 10 }}>
            <TextWidget
              text="Set up a commute"
              maxLines={1}
              style={{ color: palette.ink, fontSize: 15, fontWeight: '900' }}
            />
            <TextWidget
              text="Start AM/PM trips in one tap"
              maxLines={1}
              truncate="END"
              style={{ color: palette.muted, fontSize: 12 }}
            />
          </FlexWidget>
        </FlexWidget>
        <SetupButton palette={palette} height={40} />
      </FlexWidget>
    );
  }

  if (size === 'tall') {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: buildOpenSavedUrl() }}
        accessibilityLabel="Set up a commute in WakeStop"
        style={root}
      >
        <Brand palette={palette} />
        <FlexWidget
          style={{ width: 'match_parent', flexDirection: 'column', alignItems: 'center' }}
        >
          <LogoBadge palette={palette} diameter={60} logoSize={36} />
          <TextWidget
            text="Set up a commute"
            style={{
              color: palette.ink,
              fontSize: 19,
              fontWeight: '900',
              marginTop: 10,
            }}
          />
          <TextWidget
            text={body}
            maxLines={2}
            style={{
              color: palette.muted,
              fontSize: 12,
              textAlign: 'center',
              marginTop: 4,
            }}
          />
        </FlexWidget>
        <SetupButton palette={palette} height={44} />
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: buildOpenSavedUrl() }}
      accessibilityLabel="Set up a commute in WakeStop"
      style={root}
    >
      <Brand palette={palette} />
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
        <TextWidget
          text="Set up a commute"
          style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}
        />
        <TextWidget
          text={body}
          maxLines={2}
          style={{ color: palette.muted, fontSize: 12, marginTop: 4 }}
        />
      </FlexWidget>
      <SetupButton palette={palette} height={44} />
    </FlexWidget>
  );
}

function WidgetBody({
  palette,
  state,
  size,
}: {
  palette: Palette;
  state: CommuteWidgetState;
  size: WidgetSize;
}) {
  if (state.kind === 'trip') {
    return (
      <TripWidget
        palette={palette}
        trip={state.trip}
        confirmingStop={state.confirmingStop}
        size={size}
      />
    );
  }
  if (state.kind === 'commute') {
    return (
      <CommuteLegsWidget
        palette={palette}
        route={state.route}
        legs={state.legs}
        current={state.current}
        size={size}
      />
    );
  }
  return <EmptyWidget palette={palette} size={size} />;
}

export function renderCommuteWidget(
  state: CommuteWidgetState,
  widgetInfo?: Pick<WidgetInfo, 'height'>,
) {
  const size = widgetSizeForHeight(widgetInfo?.height);
  return {
    light: <WidgetBody palette={LIGHT} state={state} size={size} />,
    dark: <WidgetBody palette={DARK} state={state} size={size} />,
  };
}
