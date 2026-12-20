import { useEffect, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useBatteryLevel } from 'expo-battery';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { C } from '../theme';
import { haptic } from '../haptics';
import { detectHost, SERVER_PORT } from '../net/connection';
import { useSettings } from '../store/settings';
import { GAMES } from '../controls/games';

export default function GameLibrary({ onSelectGame, onOpenSettings }) {
  const { settings, update } = useSettings();
  const battery = useBatteryLevel();
  const host = detectHost(settings.host);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }).start(); }, [fade]);
  return <View style={s.root}>
    <View style={s.header}>
      <View style={s.identity}>
        <View style={[s.dot, { backgroundColor: host ? C.ok : C.err }]} />
        <Text style={s.meta} numberOfLines={1}>{host ? `${host}:${SERVER_PORT}` : 'Sin conexión al Mac'}</Text>
        <Text style={s.meta}>·</Text><MaterialCommunityIcons name="battery" size={13} color={C.inkDim} /><Text style={s.meta}>{battery >= 0 ? `${Math.round(battery * 100)}%` : '—'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajustes" onPress={() => { haptic.select(); onOpenSettings(); }} style={s.gear}><MaterialCommunityIcons name="cog-outline" size={17} color={C.ink} /></Pressable>
    </View>
    <View style={s.heading}><Text style={s.kicker}>EL CONTROL · ASTRIS</Text><Text style={s.title}>¿A qué jugamos?</Text><Text style={s.subtitle}>Elige un juego para ver sus controles</Text></View>
    <Animated.View style={[s.fill, { opacity: fade }]}>
      <ScrollView contentContainerStyle={s.grid} showsVerticalScrollIndicator={false}>
        {GAMES.map(game => <Pressable key={game.id} accessibilityRole="button" accessibilityLabel={`${game.title}. ${game.description}`} onPress={() => { haptic.select(); update({ game: game.id, controllerMode: 'adapted' }); onSelectGame(game.id); }} style={({ pressed }) => [s.card, { borderColor: `${game.color}60`, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          <View style={[s.iconWrap, { backgroundColor: `${game.color}25` }]}><MaterialCommunityIcons name={game.icon} size={24} color={game.color} /></View>
          <View style={s.cardText}><Text style={s.gameTitle} numberOfLines={2}>{game.title}</Text><Text style={s.description}>{game.description}</Text></View>
          <Text style={[s.arrow, { color: game.color }]}>›</Text>
        </Pressable>)}
      </ScrollView>
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10 },
  header: { height: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 }, meta: { color: C.inkDim, fontSize: 10 },
  gear: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: C.chip }, gearText: { color: C.ink, fontSize: 16 },
  heading: { paddingTop: 10, paddingBottom: 12 }, kicker: { color: C.inkDim, fontSize: 9, letterSpacing: 2.4, fontWeight: '800' }, title: { color: C.ink, fontSize: 27, fontWeight: '900', marginTop: 3 }, subtitle: { color: C.inkDim, fontSize: 11, marginTop: 2 },
  fill: { flex: 1 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 4 },
  card: { width: '48.5%', minHeight: 112, backgroundColor: '#151922', borderWidth: 1, borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, iconWrap: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center' }, icon: { fontSize: 24 }, cardText: { flex: 1, gap: 5 }, gameTitle: { color: C.ink, fontSize: 13, lineHeight: 17, fontWeight: '800' }, description: { color: C.inkDim, fontSize: 9, lineHeight: 12 }, arrow: { fontSize: 25, fontWeight: '500' },
});
