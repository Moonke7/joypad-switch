import { StyleSheet, Text, View } from 'react-native';
import Stick from './Stick';
import DPad from './DPad';
import FaceButtons from './FaceButtons';
import ShoulderCluster from './ShoulderCluster';
import RecessedBtn from './RecessedBtn';

export default function ClassicController({ send, profile }) {
  return <View style={s.root}>
    <View style={s.left}>
      <ShoulderCluster send={send} style={s.shoulders} btnStyle={s.shoulderBtn} textStyle={s.label}
        buttons={[{ name: 'zl', label: 'ZL', kind: 'trigger' }, { name: 'l', label: 'L', kind: 'shoulder' }]} />
      <View style={s.leftControls}><DPad send={send} /><Stick stickId="L" send={send} floating={profile.stickFloating} /></View>
      <View style={s.utility}><RecessedBtn name="minus" label="−" send={send} style={s.utilityBtn} /><Text style={s.utilityCaption}>−</Text></View>
    </View>
    <View style={s.center}><Text style={s.logo}>SWITCH</Text><Text style={s.sub}>MANDO CLÁSICO</Text></View>
    <View style={s.right}>
      <ShoulderCluster send={send} style={s.shoulders} btnStyle={s.shoulderBtn} textStyle={s.label}
        buttons={[{ name: 'r', label: 'R', kind: 'shoulder' }, { name: 'zr', label: 'ZR', kind: 'trigger' }]} />
      <View style={s.rightControls}><FaceButtons send={send} swap={profile.swapAB} /><Stick stickId="R" send={send} /></View>
      <View style={s.utility}><RecessedBtn name="plus" label="+" send={send} style={s.utilityBtn} /><Text style={s.utilityCaption}>+</Text></View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#11151d', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 10 },
  left: { width: '38%', height: '100%', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  right: { width: '38%', height: '100%', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, logo: { color: 'rgba(255,255,255,0.28)', fontSize: 12, fontWeight: '900', letterSpacing: 3 }, sub: { color: 'rgba(255,255,255,0.20)', fontSize: 7, letterSpacing: 1, marginTop: 4 },
  shoulders: { flexDirection: 'row', gap: 8, width: '100%', justifyContent: 'center' }, shoulderBtn: { width: 76, height: 34, borderRadius: 10 }, label: { color: '#fff', fontSize: 12, fontWeight: '800' },
  leftControls: { flex: 1, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  rightControls: { flex: 1, width: '100%', flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center' },
  utility: { height: 26, alignItems: 'center', justifyContent: 'center' }, utilityBtn: { width: 46, height: 24, borderRadius: 7 }, utilityCaption: { position: 'absolute', color: '#e4e6eb', fontSize: 11, fontWeight: '800' },
});
