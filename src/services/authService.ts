import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LIMITS, sanitizeString } from '../lib/validation';
import { BusinessProfile, UserProfile, UserRole } from '../types/vyapar';

export interface RegistrationPayload {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  role: UserRole;
  businessName: string;
  city: string;
  address: string;
}

export interface GoogleOnboardingPayload {
  fullName: string;
  phone: string;
  role: UserRole;
  businessName: string;
  city: string;
  address: string;
}

export async function fetchUserAndBusiness(uid: string): Promise<{
  userProfile: UserProfile | null;
  businessProfile: BusinessProfile | null;
}> {
  let userProfile: UserProfile | null = null;
  let businessProfile: BusinessProfile | null = null;

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      userProfile = userSnap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (userProfile?.businessId) {
    try {
      const bizSnap = await getDoc(doc(db, 'businesses', userProfile.businessId));
      if (bizSnap.exists()) {
        businessProfile = bizSnap.data() as BusinessProfile;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `businesses/${userProfile.businessId}`);
    }
  }

  return { userProfile, businessProfile };
}

export async function createProfileRecordsForUser(
  firebaseUser: User,
  details: Omit<RegistrationPayload, 'password' | 'email'> & { email?: string }
): Promise<{ userProfile: UserProfile; businessProfile: BusinessProfile }> {
  const uid = firebaseUser.uid;
  const businessId = `biz_${uid}`;
  const fullName = sanitizeString(details.fullName, LIMITS.FULL_NAME_MAX);
  const email = sanitizeString(details.email || firebaseUser.email || '', LIMITS.EMAIL_MAX);
  const phone = sanitizeString(details.phone, LIMITS.PHONE_MAX);
  const businessName = sanitizeString(details.businessName, LIMITS.NAME_MAX);
  const city = sanitizeString(details.city, LIMITS.CITY_MAX);
  const address = sanitizeString(details.address, LIMITS.ADDRESS_MAX);

  if (!fullName || !email || phone.length < LIMITS.PHONE_MIN || !businessName || !city || !address) {
    throw new Error('Please fill out all required profile and business fields.');
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', uid);
  const businessRef = doc(db, 'businesses', businessId);

  const userData = {
    uid,
    fullName,
    email,
    phone,
    role: details.role,
    businessId,
    isActive: true,
    createdAt: serverTimestamp(),
  };

  const businessData = {
    businessId,
    ownerId: uid,
    businessName,
    businessType: details.role,
    city,
    address,
    phone,
    isVerified: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(userRef, userData);
  batch.set(businessRef, businessData);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const { userProfile, businessProfile } = await fetchUserAndBusiness(uid);
  if (!userProfile || !businessProfile) {
    throw new Error('Account profile was created but could not be loaded.');
  }

  return { userProfile, businessProfile };
}

export async function registerWithEmail(payload: RegistrationPayload): Promise<{
  user: User;
  userProfile: UserProfile;
  businessProfile: BusinessProfile;
}> {
  const cred = await createUserWithEmailAndPassword(
    auth,
    payload.email.trim(),
    payload.password
  );
  try {
    const { userProfile, businessProfile } = await createProfileRecordsForUser(cred.user, payload);
    return { user: cred.user, userProfile, businessProfile };
  } catch (error) {
    // Clean up auth user if Firestore profile creation failed
    try {
      await cred.user.delete();
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function sendResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function updateAccountAndBusinessSettings(params: {
  uid: string;
  businessId: string;
  role: UserRole;
  fullName: string;
  phone: string;
  email: string;
  businessName: string;
  city: string;
  address: string;
}): Promise<void> {
  const fullName = sanitizeString(params.fullName, LIMITS.FULL_NAME_MAX);
  const phone = sanitizeString(params.phone, LIMITS.PHONE_MAX);
  const email = sanitizeString(params.email, LIMITS.EMAIL_MAX);
  const businessName = sanitizeString(params.businessName, LIMITS.NAME_MAX);
  const city = sanitizeString(params.city, LIMITS.CITY_MAX);
  const address = sanitizeString(params.address, LIMITS.ADDRESS_MAX);

  if (!fullName || phone.length < LIMITS.PHONE_MIN || !businessName || !city || !address) {
    throw new Error('All profile and business fields are required.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', params.uid), {
    fullName,
    phone,
    email,
  });

  batch.update(doc(db, 'businesses', params.businessId), {
    businessName,
    city,
    address,
    phone,
    updatedAt: serverTimestamp(),
  });

  if (params.role === 'wholesaler') {
    try {
      const listingsSnap = await getDocs(
        query(collection(db, 'wholesalerListings'), where('ownerId', '==', params.uid))
      );
      listingsSnap.forEach((listingDoc) => {
        if (listingDoc.data().wholesalerId === params.businessId) {
          batch.update(listingDoc.ref, {
            wholesalerName: businessName,
            wholesalerCity: city,
            wholesalerAddress: address,
            wholesalerPhone: phone,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'wholesalerListings');
    }
  } else if (params.role === 'distributor') {
    try {
      const listingsSnap = await getDocs(
        query(collection(db, 'distributorListings'), where('ownerId', '==', params.uid))
      );
      listingsSnap.forEach((listingDoc) => {
        if (listingDoc.data().distributorId === params.businessId) {
          batch.update(listingDoc.ref, {
            distributorName: businessName,
            distributorCity: city,
            distributorAddress: address,
            distributorPhone: phone,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'distributorListings');
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${params.businessId}`);
  }
}

export async function switchUserRoleWorkspace(params: {
  userProfile: UserProfile;
  currentBusiness: BusinessProfile;
  targetRole: UserRole;
}): Promise<{ businessProfile: BusinessProfile; isNewWorkspace: boolean }> {
  const { userProfile, currentBusiness, targetRole } = params;
  const uid = userProfile.uid;

  if (userProfile.role === targetRole && currentBusiness.businessType === targetRole) {
    return { businessProfile: currentBusiness, isNewWorkspace: false };
  }

  let ownedBusinesses: BusinessProfile[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'businesses'), where('ownerId', '==', uid))
    );
    ownedBusinesses = snap.docs.map((d) => d.data() as BusinessProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }

  const primaryDefaultId = `biz_${uid}`;
  const rolePrefix =
    targetRole === 'wholesaler' ? 'wh' : targetRole === 'distributor' ? 'dist' : 'ret';
  const secondaryRoleId = `biz_${rolePrefix}_${uid}`;

  const existingTargetBiz =
    ownedBusinesses.find(
      (b) =>
        b.businessType === targetRole &&
        (b.businessId === primaryDefaultId || b.businessId === secondaryRoleId)
    ) || null;

  if (existingTargetBiz) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        role: targetRole,
        businessId: existingTargetBiz.businessId,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
    return { businessProfile: existingTargetBiz, isNewWorkspace: false };
  }

  const newBusinessId = secondaryRoleId;
  const baseName =
    currentBusiness.businessName
      .replace(/\s+(Wholesale|Warehouse|Shop|Retail|Store|Distributor|Distribution)$/i, '')
      .trim() || currentBusiness.businessName;
  const suffix =
    targetRole === 'wholesaler'
      ? 'Wholesale'
      : targetRole === 'distributor'
      ? 'Distributors'
      : 'Shop';
  const newBusinessName = sanitizeString(`${baseName} ${suffix}`, LIMITS.NAME_MAX);

  const batch = writeBatch(db);
  batch.set(doc(db, 'businesses', newBusinessId), {
    businessId: newBusinessId,
    ownerId: uid,
    businessName: newBusinessName,
    businessType: targetRole,
    city: currentBusiness.city,
    address: currentBusiness.address,
    phone: currentBusiness.phone,
    isVerified: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid), {
    role: targetRole,
    businessId: newBusinessId,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const { businessProfile: loadedBiz } = await fetchUserAndBusiness(uid);
  if (!loadedBiz) {
    throw new Error('Switched workspace role, but the new business profile could not be loaded.');
  }

  return { businessProfile: loadedBiz, isNewWorkspace: true };
}
