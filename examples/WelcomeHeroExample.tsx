import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ParticleLogoHero } from './ParticleLogoHero.web';

/**
 * Reference Centered Hero Screen (Relief Final Layout)
 * - Upper ~52% stage holds the interactive 3D curl-noise particle logo with generous swirl room.
 * - `copyZone` (`flex: 1, justifyContent: 'center'`) places the brand title + subtitle
 *   mathematically dead-center between the logo bottom and the bottom CTA card.
 */
export function WelcomeHeroExample({
  onGetStarted,
  onSignIn,
}: {
  onGetStarted?: () => void;
  onSignIn?: () => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.heroCenter}>
        <View style={styles.logoStage}>
          <ParticleLogoHero
            imageSrc="./original-logo-r.jpg"
            includeGroundShadow
            sampleGrid={2260}
            pointSize={1.05}
            scatterStrength={0.4}
            curlSpeed={0.25}
            wakeDecay={0.11}
          />
        </View>

        <View style={styles.copyZone}>
          <View style={styles.copyBlock}>
            <Text style={styles.brand}>Relief</Text>
            <Text style={styles.subtitle}>
              On-demand relief teachers,{'\n'}booked in minutes.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable style={styles.primaryButton} onPress={onGetStarted}>
          <Text style={styles.primaryButtonText}>Get Started</Text>
        </Pressable>

        <Pressable style={styles.secondaryButton} onPress={onSignIn}>
          <Text style={styles.secondaryButtonText}>I already have an account</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
  },
  heroCenter: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 28,
  },
  logoStage: {
    width: '100%',
    height: '52%',
    minHeight: 280,
    maxHeight: 420,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyZone: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBlock: {
    alignItems: 'center',
  },
  brand: {
    fontSize: 58,
    fontWeight: '800',
    color: '#000000',
    letterSpacing: -1.8,
    lineHeight: 62,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '500',
    color: '#545454',
    lineHeight: 28,
    textAlign: 'center',
    maxWidth: 340,
  },
  actions: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    padding: 18,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: '#000000',
    borderRadius: 10,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    backgroundColor: '#F6F6F6',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '600',
  },
});
