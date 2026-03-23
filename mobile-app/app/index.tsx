import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, Animated, Dimensions, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/ui/ThemedText';

const { width } = Dimensions.get('window');

const COLORS = {
  background: '#FFFFFF',
  primary: '#3B82F6',
  textSecondary: '#9BA1A6',
};

const TRACK_SIZE = width * 0.45;
const CAR_WIDTH = 22;
const CAR_LENGTH = 40;

const CarShape = ({ color, rotation, style }: { color: string; rotation: string; style: any }) => (
  <View style={[styles.car, { backgroundColor: color, transform: [{ rotate: rotation }] }, style]}>
    <View style={styles.carRoof}>
      <View style={styles.windshield} />
      <View style={styles.rearWindow} />
    </View>
  </View>
);

export default function SplashScreen() {
  const router = useRouter();
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const [dots, setDots] = useState('');

  useEffect(() => {
    // Navigate to Login after 3.5 seconds
    const timer = setTimeout(() => {
      router.replace('/login');
    }, 3500);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Car Rotation Animation
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 2500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Loading Dots Animation
    const dotInterval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'));
    }, 400);

    return () => clearInterval(dotInterval);
  }, []);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        
        {/* Animated Custom Spinner */}
        <View style={styles.spinnerContainer}>
          {/* Dashed Track */}
          <View style={styles.track} />

          {/* Rotating Cars */}
          <Animated.View style={[styles.carsWrapper, { transform: [{ rotate: spin }] }]}>
            <CarShape color="#EF4444" rotation="90deg" style={{ top: -CAR_LENGTH / 2, left: TRACK_SIZE / 2 - CAR_WIDTH / 2 }} />
            <CarShape color="#3B82F6" rotation="270deg" style={{ bottom: -CAR_LENGTH / 2, left: TRACK_SIZE / 2 - CAR_WIDTH / 2 }} />
            <CarShape color="#EAB308" rotation="0deg" style={{ left: -CAR_LENGTH / 2, top: TRACK_SIZE / 2 - CAR_WIDTH / 2 }} />
            <CarShape color="#14B8A6" rotation="180deg" style={{ right: -CAR_LENGTH / 2, top: TRACK_SIZE / 2 - CAR_WIDTH / 2 }} />
          </Animated.View>
        </View>

        {/* Loading Indicator */}
        <View style={styles.loadingContainer}>
          <ThemedText style={styles.loadingText}>Loading{dots}</ThemedText>
        </View>
        
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  spinnerContainer: {
    width: TRACK_SIZE,
    height: TRACK_SIZE,
    marginBottom: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  track: {
    position: 'absolute',
    width: TRACK_SIZE,
    height: TRACK_SIZE,
    borderRadius: TRACK_SIZE / 2,
    borderWidth: 3,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  carsWrapper: {
    position: 'absolute',
    width: TRACK_SIZE,
    height: TRACK_SIZE,
  },
  car: {
    position: 'absolute',
    width: CAR_WIDTH,
    height: CAR_LENGTH,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carRoof: {
    width: CAR_WIDTH - 6,
    height: CAR_LENGTH - 16,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 4,
    justifyContent: 'space-between',
  },
  windshield: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  rearWindow: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  loadingContainer: {
    alignItems: 'center',
    height: 30, // Fixed height to prevent shifting
    width: 100, // Fixed width so text centering doesn't jump
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 2,
    textAlign: 'left',
    width: '100%',
  }
});
