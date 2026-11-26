import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { fetchUserAndBusiness } from '../services/authService';
import { BusinessProfile, UserProfile } from '../types/vyapar';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  businessProfile: BusinessProfile | null;
  authReady: boolean;
  needsOnboarding: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const loadProfiles = useCallback(async (user: User | null) => {
    if (!user) {
      setUserProfile(null);
      setBusinessProfile(null);
      return;
    }
    try {
      const { userProfile: up, businessProfile: bp } = await fetchUserAndBusiness(user.uid);
      setUserProfile(up);
      setBusinessProfile(bp);
    } catch {
      setUserProfile(null);
      setBusinessProfile(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfiles(auth.currentUser);
  }, [loadProfiles]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadProfiles(user);
      } else {
        setUserProfile(null);
        setBusinessProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadProfiles]);

  const needsOnboarding = Boolean(firebaseUser && authReady && (!userProfile || !businessProfile));

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        businessProfile,
        authReady,
        needsOnboarding,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
