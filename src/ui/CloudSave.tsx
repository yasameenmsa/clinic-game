import { useEffect, useState } from 'react';
import {
  cloudGetUser,
  cloudSignIn,
  cloudSignOut,
  cloudSignUp,
  isCloudConfigured,
  syncCloudSave,
} from '../cloud/supabase';
import type { SaveData } from '../state/save';

interface CloudSaveProps {
  onBack: () => void;
  onApplySave: (merged: SaveData) => void;
}

function errorText(message: string): string {
  if (message.includes('already registered') || message.includes('already exists')) {
    return 'هاد الإيميل مسجل من قبل — جرّب تسجيل الدخول السحابي.';
  }
  if (message.includes('Invalid login')) {
    return 'الإيميل أو كلمة المرور غلط.';
  }
  if (message.includes('Email not confirmed')) {
    return 'الحساب لسه ما تأكد — افتح إيميلك واكبس رابط التأكيد وبعدين سجّل دخول.';
  }
  return 'صار خطأ بالاتصال — تأكد من النت وجرّب مرة ثانية.';
}

export default function CloudSave({ onBack, onApplySave }: CloudSaveProps) {
  const configured = isCloudConfigured();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) {
      return;
    }
    void cloudGetUser()
      .then((user) => setCloudEmail(user?.email ?? null))
      .catch(() => undefined);
  }, [configured]);

  const runSync = async () => {
    const user = await cloudGetUser();
    if (!user) {
      setMessage('وصلك رابط تأكيد على إيميلك — أكّده وبعدين سجّل دخول سحابي حتى نزامن الحفظ.');
      return;
    }
    const merged = await syncCloudSave(user.id);
    onApplySave(merged);
    setCloudEmail(user.email ?? null);
    setMessage('تمت المزامنة ✓ حفظك المحلي والسحابي صاروا واحد.');
  };

  const handleSignUp = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const { error: signUpError } = await cloudSignUp(email.trim(), password);
      if (signUpError) {
        setError(errorText(signUpError.message));
        return;
      }
      await runSync();
    } catch {
      setError(errorText('network'));
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const { error: signInError } = await cloudSignIn(email.trim(), password);
      if (signInError) {
        setError(errorText(signInError.message));
        return;
      }
      await runSync();
    } catch {
      setError(errorText('network'));
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await runSync();
    } catch {
      setError(errorText('network'));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await cloudSignOut();
      setCloudEmail(null);
      setMessage('تسجل خروجك من السحابة. حفظك المحلي على الجهاز ما تغيّر.');
    } catch {
      setError(errorText('network'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <div className="page__inner">
        <button type="button" className="btn btn--ghost back-btn" onClick={onBack}>
          ← رجوع
        </button>
        <h1 className="page__title">الحفظ السحابي</h1>
        <p className="page__lead">
          اختياري: الحفظ المحلي على جهازك بيضل شغال دايمًا وببدون نت. السحابة بس بتزامن تقدّمك
          بين أجهزتك (النجوم، النقاط، والمشتريات تبقى معك وين ما تلعب).
        </p>

        {!configured ? (
          <div className="card">الحفظ السحابي لسه ما تهيأ بهالنسخة — حفظ الجهاز شغال عادي.</div>
        ) : cloudEmail ? (
          <>
            <div className="card">
              مسجل سحابيًا بـ<strong> {cloudEmail} </strong>
              والحفظ بيتزامن بعد كل مرحلة تلقائيًا.
            </div>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => void handleSyncNow()}
            >
              زامن هلق
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => void handleSignOut()}
            >
              تسجيل الخروج السحابي
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>الإيميل</span>
              <input
                className="field__input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </label>
            <label className="field">
              <span>كلمة المرور</span>
              <input
                className="field__input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !email.trim() || password.length < 6}
              onClick={() => void handleSignUp()}
            >
              إنشاء حساب سحابي ورفع حفظي
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy || !email.trim() || !password}
              onClick={() => void handleSignIn()}
            >
              تسجيل الدخول السحابي
            </button>
            <p className="page__lead">
              أول مرة بتفعّل السحابة، حفظ جهازك الحالي هو اللي بينرفع. بعدين على أي جهاز تاني،
              بس سجّل دخول سحابي وبيتزامنوا تلقائيًا.
            </p>
          </>
        )}

        {message && <div className="advice-card">{message}</div>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
