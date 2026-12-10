import { Icon, legacyAssets as assets, type IconName } from './components/Icons';
export { assets, type IconName, Icon };
import React, { type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native-web";


export const colors = {
  background: "#faf9f6",
  ink: "#1e293b",
  muted: "#64748b",
  border: "#eaede9",
  white: "#ffffff",
  yellow: "#fdf0a6",
  mint: "#ddf3d5",
  mintInk: "#4a7051",
  sky: "#d8f0fa",
  skyInk: "#40718a",
  skyLine: "#bbdce9",
  error: "#b4533f",
  primary: "#10b981",
};

// Wireframe shorthand color palette
export const c = {
  bg: '#F7F6F2',
  card: '#FFFFFF',
  line: '#D9D9D9',
  block: '#E6E6E6',
  ink: '#1F2A44',
  mute: '#7A8399',
  yellow: '#FFEFA0',
  green: '#DDF0D3',
  mint: '#DDF0D3',
  blue: '#D8EDF8',
  red: '#FBDAD6',
  dark: '#3E6B52',
};

export const fonts = {
  interRegular: "'Inter', sans-serif",
  interMedium: "'Inter', sans-serif",
  interSemiBold: "'Inter', sans-serif",
  interBold: "'Inter', sans-serif",
  interExtraBold: "'Inter', sans-serif",
  jakartaExtraBold: "'Plus Jakarta Sans', sans-serif",
};



// Wireframe Typography & Layout Primitives
// Smallest readable text size on a phone. Smaller sizes are raised to this.
export const MIN_TEXT_SIZE = 11;

export const Txt = ({ s = 14, w = '400', color = c.ink, style, children, ...rest }: any) => (
  <Text {...rest} style={[{ fontSize: Math.max(s, MIN_TEXT_SIZE), fontWeight: w, color, fontFamily: fonts.interRegular }, style]}>
    {children}
  </Text>
);

export const Card = ({ bg = c.card, style, children }: { bg?: string; style?: ViewStyle | ViewStyle[]; children?: ReactNode }) => (
  <View style={[st.card, { backgroundColor: bg }, style as any]}>{children}</View>
);

export const Ph = ({ w, h, r = 12, label, style }: { w?: number | string; h: number; r?: number; label?: string; style?: ViewStyle }) => (
  <View style={[{ width: w as any, height: h, borderRadius: r, backgroundColor: c.block, alignItems: 'center', justifyContent: 'center' }, style]}>
    {label ? <Txt s={11} color={c.mute}>{label}</Txt> : null}
  </View>
);

export const Avatar = ({ size = 40, label, uri }: { size?: number; label?: string; uri?: string | null }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.yellow, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
    {uri ? (
      <img src={uri} alt={label ? `${label} profile photo` : 'Profile photo'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    ) : label ? (
      <Txt s={size * 0.38} w="700">{label}</Txt>
    ) : (
      <Icon name="user" size={size * 0.55} />
    )}
  </View>
);

export const Pill = ({ children, active, bg, icon, onPress }: { children: ReactNode; active?: boolean; bg?: string; icon?: IconName; onPress?: () => void }) => (
  <Pressable onPress={onPress} style={[st.pill, { backgroundColor: bg ?? (active ? c.yellow : c.card) }]}>
    {icon ? <Icon name={icon} size={14} color={c.ink} /> : null}
    <Txt s={12} w={active ? '700' : '500'}>{children}</Txt>
  </Pressable>
);

export const Btn = ({ children, bg = c.yellow, onPress, style, disabled = false }: { children: ReactNode; bg?: string; onPress?: () => void; style?: ViewStyle; disabled?: boolean }) => (
  <Pressable
    disabled={disabled}
    onPress={disabled ? undefined : onPress}
    style={({ pressed }: { pressed: boolean }) => [st.btn, { backgroundColor: bg, opacity: disabled ? 0.55 : 1 }, style]}
  >
    <Txt w="700">{children}</Txt>
  </Pressable>
);

export const IconBox = ({ size = 36, label = '', onPress }: { size?: number; label?: string; onPress?: () => void }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }: { pressed: boolean }) => [
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.card,
        borderWidth: 1,
        borderColor: c.line,
        alignItems: 'center',
        justifyContent: 'center',
        cursor: onPress ? ('pointer' as any) : undefined,
      },
    ]}
  >
    {label === 'cal' ? <Icon name="calendar" size={size * 0.52} color={c.ink} /> :
     label === 'bell' ? <Icon name="bell" size={size * 0.52} color={c.ink} /> :
     label === 'camera' ? <Icon name="camera" size={size * 0.52} color={c.ink} /> :
     label === 'flash' ? <Icon name="sparkles" size={size * 0.52} color={c.ink} /> :
     label === 'img' ? <Icon name="sprout" size={size * 0.52} color={c.ink} /> :
     label === 'flip' ? <Icon name="arrow" size={size * 0.52} color={c.ink} /> :
     label === 'settings' || label === '⚙' ? <Icon name="settings" size={size * 0.52} color={c.ink} /> :
     label === 'wallet' ? <Icon name="gift" size={size * 0.52} color={c.ink} /> :
     label === 'edit' ? <Icon name="edit" size={size * 0.52} color={c.ink} /> :
     label === 'trash' ? <Icon name="trash" size={size * 0.52} color="#C0504A" /> :
     label === 'plus' ? <Icon name="plus" size={size * 0.52} color={c.ink} /> :
     label === 'lock' ? <Icon name="lock" size={size * 0.52} color={c.ink} /> :
     label === 'mail' ? <Icon name="mail" size={size * 0.52} color={c.ink} /> :
     <Icon name={label} size={size * 0.52} color={c.ink} />}
  </Pressable>
);

export const Row = ({ style, children }: { style?: ViewStyle | ViewStyle[]; children?: ReactNode }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center' }, style as any]}>{children}</View>
);

export const TwoToneCalorieRing = ({
  size = 190,
  strokeWidth = 14,
  consumed = 0,
  goal = 2000,
  trackColor = '#E0F2FE',
  progressColor = '#0284C7',
  overflowColor = '#BE123C',
  pulseWhenFull = false,
  children,
}: {
  size?: number;
  strokeWidth?: number;
  consumed?: number;
  goal?: number;
  trackColor?: string;
  progressColor?: string;
  /** Darker second-lap arc color drawn when consumed exceeds 100% of goal */
  overflowColor?: string;
  /** Subtle glow pulse when goal is achieved or exceeded */
  pulseWhenFull?: boolean;
  children?: ReactNode;
}) => {
  const [animateIn, setAnimateIn] = React.useState(false);

  React.useEffect(() => {
    const id = requestAnimationFrame(() => setAnimateIn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const safeGoal = Math.max(1, goal || 2000);
  const safeConsumed = Math.max(0, consumed || 0);
  const rawRatio = safeConsumed / safeGoal;
  const baseRatio = animateIn ? Math.min(1, rawRatio) : 0;
  const overflowRatio = animateIn && rawRatio > 1 ? Math.min(1, rawRatio - 1) : 0;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const baseDashoffset = circumference - baseRatio * circumference;
  const overflowDashoffset = circumference - overflowRatio * circumference;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${Math.round(safeConsumed)} of ${Math.round(safeGoal)} kcal, ${Math.round(rawRatio * 100)} percent`}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', position: 'relative' }}
    >
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className={pulseWhenFull ? 'cs-ring-pulse' : undefined}
        style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}
      >
        {/* Background track ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Primary progress arc (0% -> 100%) */}
        {rawRatio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={baseDashoffset}
            strokeLinecap="round"
            fill="none"
            style={{
              transition: 'stroke-dashoffset 0.65s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.3s ease',
            }}
          />
        )}
        {/* Overflow second-lap arc (>100%, e.g., 123% shows a 23% overflow lap) */}
        {rawRatio > 1 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={overflowColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={overflowDashoffset}
            strokeLinecap="round"
            fill="none"
            style={{
              transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.3s ease',
            }}
          />
        )}
      </svg>
      {children ? (
        <View
          style={{
            position: 'absolute',
            alignItems: 'center',
            justifyContent: 'center',
            width: size - strokeWidth * 2 - 14,
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
};

export const Ring = ({
  size = 56,
  label,
  progress = 0.91,
  trackColor = '#E0F2FE',
  progressColor = '#0284C7',
}: {
  size?: number;
  label?: string;
  progress?: number;
  trackColor?: string;
  progressColor?: string;
}) => {
  const strokeWidth = Math.max(3.5, size / 14);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, progress ?? 0));
  const strokeDashoffset = circumference - ratio * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
          />
        )}
      </svg>
      {label ? (
        <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
          <Txt s={Math.max(9, size / 4.2)} w="700">{label}</Txt>
        </View>
      ) : null}
    </View>
  );
};

export const Title = ({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) => (
  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
    <View style={{ flex: 1, paddingRight: 12 }}>
      <Txt s={26} w="800">{title}</Txt>
      {sub ? <Txt s={13} color={c.mute} style={{ marginTop: 4 }}>{sub}</Txt> : null}
    </View>
    {right}
  </Row>
);

// One segmented control for every tab/range switch. `compact` fits in a card header.
export const Segmented = ({ items, active, onSelect, compact = false }: { items: string[]; active: number; onSelect?: (index: number) => void; compact?: boolean }) => (
  <Row style={[st.seg, compact && { marginBottom: 0, padding: 3 }]}>
    {items.map((t, i) => (
      <Pressable
        key={t}
        accessibilityRole={'tab' as any}
        accessibilityState={{ selected: i === active }}
        onPress={() => onSelect && onSelect(i)}
        style={[st.segItem, compact && { minHeight: 34, paddingVertical: 0, justifyContent: 'center' }, i === active && { backgroundColor: c.card, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' as any }]}
      >
        <Txt s={12} w={i === active ? '700' : '500'} color={i === active ? c.ink : c.mute}>{t}</Txt>
      </Pressable>
    ))}
  </Row>
);

// Card title row used by every dashboard card: icon circle, title, optional subtitle and right slot.
// `icon` takes an icon name, or a ready-made animated icon from components/AnimatedIcons.
export const CardHeader = ({ icon, title, sub, right, iconBg = c.yellow }: { icon: IconName | ReactNode; title: string; sub?: string; right?: ReactNode; iconBg?: string }) => (
  <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
    <Row style={{ alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
      {typeof icon === 'string' ? (
        <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={icon as IconName} size={16} color={c.ink} />
        </View>
      ) : (
        icon
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt s={16} w="800">{title}</Txt>
        {sub ? <Txt s={12} color={c.mute}>{sub}</Txt> : null}
      </View>
    </Row>
    {right}
  </Row>
);

// Section title between cards. Cards keep 16px below them, so 8px here gives 24px above a section.
export const SectionHead = ({ title, right }: { title: string; right?: string }) => (
  <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 12 }}>
    <Txt s={18} w="800">{title}</Txt>
    {right ? <Txt s={12} color={c.mute}>{right}</Txt> : null}
  </Row>
);

export const TABS = ['Home', 'Social', 'Scan', 'Trend', 'Profile'];

export const TabBar = ({ active, onSelectTab }: { active: string; onSelectTab?: (tab: string) => void }) => {
  const tabsConfig = [
    { name: 'Home', icon: 'home', label: 'Home' },
    { name: 'Social', icon: 'social', label: 'Social' },
    { name: 'Scan', icon: 'camera', label: 'Scan' },
    { name: 'Trend', icon: 'trend', label: 'Trends' },
    { name: 'Profile', icon: 'profile', label: 'Profile' },
  ];

  return (
    <Row style={st.tabbar}>
      {tabsConfig.map((item) => {
        const isScan = item.name === 'Scan';
        const isSelected = item.name === active || (item.name === 'Social' && active.startsWith('Social')) || (item.name === 'Trend' && active.startsWith('Trend'));
        return (
          <Pressable
            key={item.name}
            onPress={() => onSelectTab && onSelectTab(item.name)}
            style={{ alignItems: 'center', flex: 1, marginTop: isScan ? -22 : 0, cursor: 'pointer' as any }}
          >
            <View
              style={{
                width: isScan ? 54 : 38,
                height: isScan ? 54 : 32,
                borderRadius: isScan ? 27 : 16,
                backgroundColor: isScan ? c.yellow : isSelected ? '#FFEFA0' : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 2,
                borderWidth: isScan ? 3 : 0,
                borderColor: '#ffffff',
                boxShadow: isScan ? '0 4px 10px rgba(0,0,0,0.18)' : undefined,
              }}
            >
              <Icon
                name={item.icon}
                size={isScan ? 24 : 18}
                color={isSelected || isScan ? c.ink : c.mute}
              />
            </View>
            <Txt s={11} w={isSelected ? '800' : '600'} color={isSelected ? c.ink : c.mute}>
              {item.label}
            </Txt>
          </Pressable>
        );
      })}
    </Row>
  );
};

export const Screen = ({
  tab,
  hideTabBar = false,
  children,
  footer,
  onSelectTab,
}: {
  tab?: string;
  hideTabBar?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  onSelectTab?: (tab: string) => void;
}) => {
  const allowedTabs = ['Home', 'Social', 'Trend', 'Profile'];
  const shouldShowTabBar = !hideTabBar && Boolean(tab && allowedTabs.some((t) => tab === t || tab.startsWith(`${t} `) || tab.startsWith(`${t}·`)));

  return (
    <View
      style={{
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100vw',
        overflowX: 'hidden' as any,
        backgroundColor: c.bg,
        position: 'relative',
        paddingBottom: (shouldShowTabBar ? 'calc(110px + env(safe-area-inset-bottom))' : 'calc(32px + env(safe-area-inset-bottom))') as any,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 580,
          marginHorizontal: 'auto' as any,
          paddingHorizontal: 16,
          paddingTop: 20,
          boxSizing: 'border-box' as any,
        }}
      >
        {children}
      </View>
      {footer}
      {shouldShowTabBar ? <TabBar active={tab!} onSelectTab={onSelectTab} /> : null}
    </View>
  );
};

export const MealRow = ({
  meta,
  name,
  kcal,
  onPress,
  onDelete,
}: {
  meta: string;
  name: string;
  kcal: string;
  onPress?: () => void;
  onDelete?: () => void;
}) => (
  <Card style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, padding: 12 }}>
    <Ph w={68} h={68} label="MEAL" />
    <View style={{ flex: 1, marginHorizontal: 12 }}>
      <Txt s={11} color={c.mute}>{meta}</Txt>
      <Txt s={15} w="700" style={{ marginVertical: 2 }}>{name}</Txt>
      <Txt s={12} color={c.mute}>{kcal}</Txt>
    </View>
    {onDelete ? (
      <IconBox label="close" onPress={onDelete} size={36} />
    ) : (
      <IconBox label="+" onPress={onPress} size={30} />
    )}
  </Card>
);

export const Post = ({
  user,
  place,
  kcal,
  caption,
  pct,
  streak = 1,
  avatarUrl,
  image,
  likes = 124,
  liked = false,
  comments = [],
  onLike,
  onAddComment,
  tags = [],
}: {
  tags?: Array<{ label: string; bg: string; color: string }>;
  user: string;
  place: string;
  kcal: string;
  caption: string;
  pct: string;
  streak?: number;
  avatarUrl?: string;
  image?: string;
  likes?: number;
  liked?: boolean;
  comments?: string[];
  onLike?: () => void;
  onAddComment?: (text: string) => void;
}) => {
  const [commentInput, setCommentInput] = React.useState('');
  return (
    <Card style={{ marginBottom: 16 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Row style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Avatar size={36} uri={avatarUrl} label={user.charAt(0)} />
          <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
            <Txt w="700" numberOfLines={1}>{user}</Txt>
            <Txt s={12} color={c.mute} numberOfLines={1}>{place}</Txt>
          </View>
        </Row>
        <Row style={{ flexShrink: 0, alignItems: 'center', gap: 4, backgroundColor: c.yellow, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Icon name="flame" size={13} color={c.ink} />
          <Txt s={12} w="700">{streak}-day streak</Txt>
        </Row>
      </Row>
      {tags.length > 0 ? (
        <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {tags.map((t) => (
            <View key={t.label} style={{ backgroundColor: t.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
              <Txt s={11} w="700" color={t.color}>{t.label}</Txt>
            </View>
          ))}
        </Row>
      ) : null}
      <Row style={{ justifyContent: 'space-between', marginVertical: 10 }}>
        <Txt s={12} w="700">{kcal}</Txt>
        <Txt s={11} color={c.mute}>{pct}</Txt>
      </Row>
      {image ? (
        <View style={{ width: '100%', height: 200, borderRadius: 16, overflow: 'hidden', backgroundColor: '#e2e8f0', marginVertical: 4 }}>
          <img
            src={image}
            alt={caption || 'Meal photo'}
            className="object-cover w-full h-full"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </View>
      ) : null}
      <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <Pressable
          onPress={onLike}
          accessibilityLabel={liked ? 'Unlike' : 'Like'}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingRight: 8 }}
        >
          <Icon name={liked ? 'heartFill' : 'heart'} size={18} color={liked ? '#E05D5D' : c.mute} />
          <Txt s={12} w="600">{likes} {likes === 1 ? 'like' : 'likes'}</Txt>
        </Pressable>
        <Txt s={12} color={c.mute}>{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</Txt>
      </Row>
      <Txt s={13} style={{ marginVertical: 8 }}>{caption}</Txt>

      {comments.map((cm, i) => (
        <Row key={i} style={{ backgroundColor: c.bg, borderRadius: 10, padding: 8, marginBottom: 4 }}>
          <Txt s={12}>{cm}</Txt>
        </Row>
      ))}

      <Row style={{ marginTop: 10, alignItems: 'center', gap: 8 }}>
        <TextInput
          value={commentInput}
          onChangeText={setCommentInput}
          onSubmitEditing={() => {
            const text = commentInput.trim();
            if (text && onAddComment) onAddComment(text);
            setCommentInput('');
          }}
          placeholder="Add a comment..."
          placeholderTextColor="#94A3B8"
          accessibilityLabel="Add a comment"
          style={{ flex: 1, minWidth: 0, height: 40, paddingHorizontal: 14, backgroundColor: c.bg, borderRadius: 999, fontSize: 14, color: c.ink }}
        />
        {commentInput.trim() ? (
          <Pressable
            onPress={() => {
              if (onAddComment) onAddComment(commentInput.trim());
              setCommentInput('');
            }}
            style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.yellow, alignItems: 'center', justifyContent: 'center' }}
          >
            <Txt s={12} w="700">Post</Txt>
          </Pressable>
        ) : null}
      </Row>
    </Card>
  );
};

// Onboarding and Landing Form Action Primitives
export function ActionButton({
  icon,
  label,
  primary = false,
  onPress,
  style,
  disabled = false,
}: {
  icon?: IconName;
  label: string;
  primary?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }: { pressed: boolean }) => [
        st.action,
        primary ? st.primaryAction : st.secondaryAction,
        pressed && st.pressed,
        disabled && st.disabledAction,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={20} /> : null}
      <Text style={st.actionLabel}>{label}</Text>
    </Pressable>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <View style={st.page}>
      <View style={st.pageColumn}>{children}</View>
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle: string;
  onBack?: () => void;
}) {
  return (
    <View style={st.heading}>
      <View style={st.headingRow}>
        {onBack ? (
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }: { pressed: boolean }) => [st.backButton, pressed && st.pressed]}
          >
            <Icon name="arrowLeft" size={20} />
          </Pressable>
        ) : null}
        <Text style={st.headingTitle}>{title}</Text>
      </View>
      <Text style={st.headingSubtitle}>{subtitle}</Text>
    </View>
  );
}

export function StepBar({ step }: { step: 1 | 2 }) {
  return (
    <View style={st.stepBar}>
      <View style={st.stepSegment} />
      <View style={[st.stepSegment, step < 2 && st.stepIdle]} />
    </View>
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={st.fieldLabel}>{children}</Text>;
}

const st = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#EFEFEF', backgroundColor: c.card },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, marginRight: 8, borderWidth: 1, borderColor: '#EEE', cursor: 'pointer' as any },
  btn: { height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, cursor: 'pointer' as any },
  seg: { backgroundColor: '#EDECE6', borderRadius: 999, padding: 4, marginBottom: 16 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999, cursor: 'pointer' as any },
  tabbar: {
    position: 'fixed' as any,
    maxWidth: 480,
    left: 12,
    right: 12,
    marginHorizontal: 'auto' as any,
    bottom: 'calc(14px + env(safe-area-inset-bottom))' as any,
    height: 64,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.92)' as any,
    backdropFilter: 'blur(12px)' as any,
    WebkitBackdropFilter: 'blur(12px)' as any,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    justifyContent: 'space-between',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.14), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
    zIndex: 90,
  },
  page: {
    minHeight: "100vh",
    width: "100%",
    backgroundColor: colors.background,
    alignItems: "center",
  },
  pageColumn: {
    width: "100%",
    maxWidth: 520,
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 20,
    boxSizing: 'border-box' as any,
  },
  action: {
    width: "100%",
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 32,
    cursor: "pointer" as any,
  },
  primaryAction: {
    borderColor: colors.yellow,
    backgroundColor: colors.yellow,
  },
  secondaryAction: {
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  disabledAction: {
    opacity: 0.5,
    cursor: "not-allowed" as any,
  },
  // Press feedback comes from the shared :active style in index.css
  pressed: {},
  actionLabel: {
    color: colors.ink,
    fontFamily: fonts.interBold,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21.75,
  },
  heading: {
    width: "100%",
    gap: 8,
  },
  headingRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 32,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer" as any,
  },
  headingTitle: {
    flex: 1,
    minWidth: 1,
    color: colors.ink,
    fontFamily: fonts.jakartaExtraBold,
    fontSize: 25,
    fontWeight: "800",
    lineHeight: 36.25,
  },
  headingSubtitle: {
    width: "100%",
    color: colors.muted,
    fontFamily: fonts.interRegular,
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 20.3,
  },
  stepBar: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
  },
  stepSegment: {
    flex: 1,
    minWidth: 1,
    height: 5,
    borderRadius: 5,
    backgroundColor: colors.yellow,
  },
  stepIdle: {
    backgroundColor: colors.border,
  },
  fieldLabel: {
    color: colors.muted,
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17.4,
  },
});

export const ModalOverlay = ({
  visible,
  children,
  zIndex = 9999,
}: {
  visible: boolean;
  children: ReactNode;
  zIndex?: number;
}) => {
  if (!visible) return null;
  const overlay = (
    <div
      className="cs-overlay"
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 14,
        zIndex,
      }}
    >
      {children}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
};
