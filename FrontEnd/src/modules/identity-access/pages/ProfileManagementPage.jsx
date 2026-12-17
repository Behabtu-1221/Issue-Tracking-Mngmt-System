import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import {
  User,
  Bell,
  Lock,
  Shield,
  Check,
  AlertCircle,
  Save,
  KeyRound,
  Laptop,
  Smartphone,
  Mail,
  Volume2,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Camera,
  Upload,
  Sliders
} from 'lucide-react';
import { useAuth } from '../../authentication/contexts/AuthContext';
import authApi from '../../authentication/api/authApi';
import { validatePasswordComplexity } from '../../authentication/utils/passwordValidation';
import ConfirmDialogModal from '../../../components/common/ConfirmDialogModal';
import AlertDialogModal from '../../../components/common/AlertDialogModal';
import NotifPreferencesTab from '../../notification/components/NotifPreferencesTab';
import { ActionButton } from '../../../components/common/ActionButton';

export default function ProfileManagementPage() {
  const { t } = useTranslation();
  const { user, refreshProfile } = useAuth();
  const location = useLocation();

  const getInitialTab = () => {
    const tabParam = new URLSearchParams(location.search).get('tab');
    if (tabParam === 'notifications' || tabParam === 'preferences') return 'notifications';
    if (tabParam === 'security') return 'security';
    return 'personal';
  };

  const [activeTab, setActiveTab] = useState(getInitialTab);

  useEffect(() => {
    const tabParam = new URLSearchParams(location.search).get('tab');
    if (tabParam === 'notifications' || tabParam === 'preferences') {
      setActiveTab('notifications');
    } else if (tabParam === 'security') {
      setActiveTab('security');
    } else if (tabParam === 'personal') {
      setActiveTab('personal');
    }
  }, [location.search]);
  const avatarInputRef = useRef(null);

  // Glass Dialog Modals State
  const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: null });
  const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'error' });

  const showAlert = (title, message, type = 'error') => {
    setAlertConfig({ isOpen: true, title, message, type });
  };

  // Avatar state
  const [avatarPreview, setAvatarPreview] = useState(user?.avatarUrl || user?.AvatarUrl || null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Personal Info Form State
  const [formData, setFormData] = useState({
    firstName: user?.firstName || user?.FirstName || '',
    lastName: user?.lastName || user?.LastName || '',
    email: user?.email || user?.Email || '',
    phoneNumber: user?.phoneNumber || user?.PhoneNumber || '',
    mobileNumber: user?.mobileNumber || user?.MobileNumber || '',
    jobTitle: user?.jobTitle || user?.JobTitle || '',
    preferredLanguage: user?.preferredLanguage || user?.PreferredLanguage || 'en'
  });

  // Sync state if user context updates
  useEffect(() => {
    if (user) {
      setFormData({
        firstName: user.firstName || user.FirstName || '',
        lastName: user.lastName || user.LastName || '',
        email: user.email || user.Email || '',
        phoneNumber: user.phoneNumber || user.PhoneNumber || '',
        mobileNumber: user.mobileNumber || user.MobileNumber || '',
        jobTitle: user.jobTitle || user.JobTitle || '',
        preferredLanguage: user.preferredLanguage || user.PreferredLanguage || 'en'
      });
      setAvatarPreview(user.avatarUrl || user.AvatarUrl || null);
    }
  }, [user]);

  // Handle avatar file selection & upload as base64 data URI
  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type and size (max 2MB)
    if (!file.type.startsWith('image/')) {
      showAlert('Invalid Format', 'Please select a valid image file (JPEG, PNG, GIF, or WebP).', 'warning');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showAlert('File Too Large', 'Profile image must be under 2 MB.', 'warning');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      // Convert to base64 data URI for storage
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataUri = ev.target.result;
        setAvatarPreview(dataUri);

        // Save to backend profile
        try {
          await authApi.updateProfile({ avatarUrl: dataUri });
          if (refreshProfile) await refreshProfile();
        } catch (err) {
          console.warn('Avatar save failed:', err.message);
        }
        setIsUploadingAvatar(false);
      };
      reader.onerror = () => {
        showAlert('Upload Failed', 'Failed to read image file.', 'error');
        setIsUploadingAvatar(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      showAlert('Processing Error', 'Failed to process avatar image.', 'error');
      setIsUploadingAvatar(false);
    }
  };



  // Password Change State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordValidation, setPasswordValidation] = useState(null);
  const [passwordMsg, setPasswordMsg] = useState({ type: '', text: '' });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Profile Save State
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });



  // Active Sessions State
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Load user sessions when security tab is opened
  useEffect(() => {
    if (activeTab === 'security') {
      loadSessions();
    }
  }, [activeTab]);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await authApi.getSessions();
      if (res.data?.status === 'success') {
        setSessions(res.data.data || []);
      }
    } catch (err) {
      console.warn('Could not load active sessions:', err.message);
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setConfirmConfig({
      isOpen: true,
      title: t('identity.revokeSessionTitle'),
      message: t('identity.revokeSessionConfirm'),
      confirmText: t('identity.revokeSessionBtn'),
      type: 'warning',
      onConfirm: async () => {
        try {
          setConfirmConfig(prev => ({ ...prev, isOpen: false }));
          await authApi.revokeSession(sessionId);
          setSessions(prev => prev.filter(s => s.UserSessionID !== sessionId));
        } catch (err) {
          showAlert(t('identity.revokeSessionFailed'), t('identity.revokeSessionFailedMsg'), 'error');
        }
      }
    });
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setProfileMsg({ type: '', text: '' });

    try {
      await authApi.updateProfile(formData);
      if (refreshProfile) await refreshProfile();
      setProfileMsg({ type: 'success', text: t('profile.personalSaved') });
    } catch (err) {
      setProfileMsg({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to update profile' });
    } finally {
      setIsSavingProfile(false);
    }
  };



  const handleNewPasswordChange = (val) => {
    setPasswordForm(prev => ({ ...prev, newPassword: val }));
    if (val) {
      setPasswordValidation(validatePasswordComplexity(val));
    } else {
      setPasswordValidation(null);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordMsg({ type: '', text: '' });

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordMsg({ type: 'error', text: t('profile.passwordMatchError') });
      return;
    }

    if (passwordValidation && !passwordValidation.isValid) {
      setPasswordMsg({ type: 'error', text: t('profile.passwordComplexityError') });
      return;
    }

    setIsChangingPassword(true);
    try {
      await authApi.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordValidation(null);
      setPasswordMsg({ type: 'success', text: t('profile.passwordChangedSuccess') });
    } catch (err) {
      setPasswordMsg({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to change password' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const userInitials = `${formData.firstName.charAt(0) || 'U'}${formData.lastName.charAt(0) || ''}`.toUpperCase();

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 55%, #4338ca 100%)',
        borderRadius: '18px',
        padding: 'clamp(20px, 4vw, 30px)',
        marginBottom: '24px',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: 'var(--shadow-md)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
          {/* Clickable Avatar with Upload Overlay */}
          <div
            onClick={() => avatarInputRef.current?.click()}
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '50%',
              position: 'relative',
              cursor: 'pointer',
              overflow: 'hidden',
              border: '3px solid rgba(255, 255, 255, 0.5)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
              flexShrink: 0
            }}
            title={t('profile.photoClickChange')}
          >
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt="Profile"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div style={{
                width: '100%',
                height: '100%',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.5rem',
                fontWeight: 700,
                letterSpacing: '0.05em',
                color: '#ffffff',
                fontFamily: "'Outfit', sans-serif"
              }}>
                {userInitials}
              </div>
            )}
            {/* Camera overlay on hover */}
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: isUploadingAvatar ? 1 : 0,
              transition: 'opacity 0.2s'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
            onMouseLeave={(e) => { if (!isUploadingAvatar) e.currentTarget.style.opacity = '0'; }}
            >
              {isUploadingAvatar ? (
                <RefreshCw size={20} color="#ffffff" style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Camera size={20} color="#ffffff" />
              )}
            </div>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={handleAvatarChange}
              style={{ display: 'none' }}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.25rem, 3.2vw, 1.625rem)', fontWeight: 700, fontFamily: "'Outfit', sans-serif", wordBreak: 'break-word', color: '#ffffff' }}>
              {formData.firstName || 'User'} {formData.lastName || 'Profile'}
            </h1>
            <p style={{ margin: '4px 0 0', opacity: 0.92, fontSize: '0.875rem', wordBreak: 'break-all', color: '#e0e7ff' }}>
              {formData.jobTitle || user?.userTypeCode || 'Employee'} • {formData.email}
            </p>
          </div>
        </div>

        <div style={{
          background: 'rgba(255, 255, 255, 0.16)',
          border: '1px solid rgba(255, 255, 255, 0.24)',
          padding: '7px 14px',
          borderRadius: '999px',
          fontSize: '0.8125rem',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          color: '#ffffff'
        }}>
          <Shield size={15} color="#34d399" />
          <span>{t('profile.roleScope')} {user?.userTypeCode || 'STAFF'}</span>
        </div>
      </div>

      {/* Profile Navigation Tabs */}
      <div
        className="flex gap-2 mb-6 overflow-x-auto pb-1 max-w-full"
        style={{ scrollbarWidth: 'none', borderBottom: '1px solid var(--color-border-subtle)' }}
      >
        {[
          { id: 'personal', label: t('profile.personalDetailsTab'), icon: User },
          { id: 'notifications', label: t('nav.notificationPreferences', 'Preferences & Channels'), icon: Sliders },
          { id: 'security', label: t('profile.securityPasswordTab'), icon: Lock }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="touch-target-sm shrink-0"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '10px 10px 0 0',
                background: isActive ? 'var(--color-surface)' : 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid var(--color-primary)' : '2px solid transparent',
                color: isActive ? 'var(--color-text)' : 'var(--color-text-muted)',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.875rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.16s'
              }}
            >
              <Icon size={16} color={isActive ? 'var(--color-primary)' : 'currentColor'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Personal Details */}
      {activeTab === 'personal' && (
        <form onSubmit={handleProfileSubmit} className="req-composer-card" style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: '16px',
          padding: 'clamp(20px, 4vw, 30px)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <h2 style={{ fontSize: '1.1875rem', marginBottom: '20px', color: 'var(--color-text)', fontWeight: 700, fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '10px' }}>
            <User size={20} color="var(--color-primary)" />
            <span>{t('profile.managePersonal')}</span>
          </h2>

          {profileMsg.text && (
            <div style={{
              padding: '12px 16px',
              borderRadius: '10px',
              marginBottom: '20px',
              background: profileMsg.type === 'success' ? 'var(--color-success-bg)' : 'var(--color-error-bg)',
              color: profileMsg.type === 'success' ? 'var(--color-success)' : 'var(--color-error)',
              border: `1px solid ${profileMsg.type === 'success' ? 'var(--color-success-border)' : 'var(--color-error-border)'}`,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.875rem',
              fontWeight: 500
            }}>
              {profileMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '20px', marginBottom: '24px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.firstName')}</label>
              <input
                type="text"
                className="enterprise-input"
                value={formData.firstName}
                onChange={e => setFormData({ ...formData, firstName: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.lastName')}</label>
              <input
                type="text"
                className="enterprise-input"
                value={formData.lastName}
                onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.workEmail')}</label>
              <input
                type="email"
                className="enterprise-input"
                value={formData.email}
                disabled
                style={{
                  background: 'var(--color-elevated)',
                  color: 'var(--color-text-muted)',
                  cursor: 'not-allowed',
                  opacity: 0.85
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.jobTitle')}</label>
              <input
                type="text"
                className="enterprise-input"
                value={formData.jobTitle}
                onChange={e => setFormData({ ...formData, jobTitle: e.target.value })}
                placeholder={t('profile.jobTitlePlaceholder')}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.officePhone')}</label>
              <input
                type="text"
                className="enterprise-input"
                value={formData.phoneNumber}
                onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })}
                placeholder="+251 ..."
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.mobilePhone')}</label>
              <input
                type="text"
                className="enterprise-input"
                value={formData.mobileNumber}
                onChange={e => setFormData({ ...formData, mobileNumber: e.target.value })}
                placeholder="+251 9..."
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={isSavingProfile}
              className="btn btn-primary"
              style={{
                gap: '8px',
                padding: '0 22px',
                minHeight: '42px',
                fontSize: '0.875rem'
              }}
            >
              <Save size={16} />
              <span>{isSavingProfile ? t('profile.savingProfile') : t('profile.saveProfile')}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Notification Preferences & Delivery Channels */}
      {activeTab === 'notifications' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <NotifPreferencesTab />
        </div>
      )}

      {/* TAB 3: Security & Credentials */}
      {activeTab === 'security' && (
        <div style={{ display: 'grid', gap: '24px' }}>
          {/* Password Change Form */}
          <form onSubmit={handlePasswordSubmit} className="req-composer-card" style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            padding: 'clamp(20px, 4vw, 30px)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <h2 style={{ fontSize: '1.1875rem', marginBottom: '6px', color: 'var(--color-text)', fontWeight: 700, fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '10px' }}>
              <KeyRound size={20} color="var(--color-primary)" />
              <span>{t('profile.changePasswordTitle')}</span>
            </h2>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem', marginBottom: '22px' }}>
              {t('profile.changePasswordDesc')}
            </p>

            {passwordMsg.text && (
              <div style={{
                padding: '12px 16px',
                borderRadius: '10px',
                marginBottom: '20px',
                background: passwordMsg.type === 'success' ? 'var(--color-success-bg)' : 'var(--color-error-bg)',
                color: passwordMsg.type === 'success' ? 'var(--color-success)' : 'var(--color-error)',
                border: `1px solid ${passwordMsg.type === 'success' ? 'var(--color-success-border)' : 'var(--color-error-border)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.875rem',
                fontWeight: 500
              }}>
                {passwordMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <div style={{ display: 'grid', gap: '18px', maxWidth: '480px', marginBottom: '24px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.currentPassword')}</label>
                <input
                  type="password"
                  className="enterprise-input"
                  value={passwordForm.currentPassword}
                  onChange={e => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.newPassword')}</label>
                <input
                  type="password"
                  className="enterprise-input"
                  value={passwordForm.newPassword}
                  onChange={e => handleNewPasswordChange(e.target.value)}
                  required
                />
              </div>

              {/* Password Strength Meter */}
              {passwordValidation && (
                <div style={{ padding: '12px 14px', background: 'var(--color-elevated)', border: '1px solid var(--color-border-subtle)', borderRadius: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: '8px' }}>
                    <span style={{ color: 'var(--color-text-secondary)' }}>{t('profile.passwordStrength')}</span>
                    <span style={{ fontWeight: 700, color: passwordValidation.score > 70 ? 'var(--color-success)' : passwordValidation.score > 40 ? 'var(--color-warning)' : 'var(--color-error)' }}>
                      {passwordValidation.strengthLabel}
                    </span>
                  </div>
                  <div style={{ height: '6px', width: '100%', background: 'var(--color-border)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${passwordValidation.score}%`,
                      background: passwordValidation.score > 70 ? 'var(--color-success)' : passwordValidation.score > 40 ? 'var(--color-warning)' : 'var(--color-error)',
                      transition: 'width 0.3s'
                    }} />
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--color-text)', marginBottom: '6px', fontWeight: 600 }}>{t('profile.confirmNewPassword')}</label>
                <input
                  type="password"
                  className="enterprise-input"
                  value={passwordForm.confirmPassword}
                  onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isChangingPassword}
              className="btn btn-primary"
              style={{
                gap: '8px',
                padding: '0 22px',
                minHeight: '42px',
                fontSize: '0.875rem'
              }}
            >
              <KeyRound size={16} />
              <span>{isChangingPassword ? t('profile.updatingPasswordBtn') : t('profile.updatePasswordBtn')}</span>
            </button>
          </form>

          {/* Active Sessions Management */}
          <div className="req-composer-card" style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            padding: 'clamp(20px, 4vw, 30px)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 style={{ fontSize: '1.1875rem', margin: 0, color: 'var(--color-text)', fontWeight: 700, fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Laptop size={20} color="var(--color-primary)" />
                  <span>{t('profile.activeSessionsTitle')}</span>
                </h2>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem', margin: '4px 0 0' }}>
                  {t('profile.activeSessionsDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={loadSessions}
                disabled={loadingSessions}
                className="btn btn-secondary touch-target-sm shrink-0"
                style={{
                  minHeight: '38px',
                  padding: '0 14px',
                  fontSize: '0.875rem',
                  gap: '6px'
                }}
              >
                <RefreshCw size={14} className={loadingSessions ? 'spin' : ''} />
                <span>{t('identity.refreshSessions')}</span>
              </button>
            </div>

            {sessions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
                {t('profile.noOtherSessions')}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {sessions.map(s => (
                  <div key={s.UserSessionID} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 p-4 rounded-xl bg-[var(--color-elevated)] border border-[var(--color-border)]">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0, flex: 1, width: '100%' }}>
                      <Laptop size={20} color="var(--color-primary)" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: 'var(--color-text)', fontWeight: 600, fontSize: '0.9375rem', wordBreak: 'break-all' }}>
                          {s.UserAgent || 'Web Browser Session'}
                        </div>
                        <div style={{ color: 'var(--color-text-muted)', fontSize: '0.8125rem', wordBreak: 'break-all', marginTop: '2px' }}>
                          {t('identity.thIpAddress')}: {s.IpAddress || 'Current Client'} • {t('identity.thLoginTimestamp')}: {s.LastSeenDateTime ? new Date(s.LastSeenDateTime).toLocaleString() : t('common.active')}
                        </div>
                      </div>
                    </div>

                    <ActionButton
                      variant="delete"
                      label={t('profile.revokeSessionBtn')}
                      onClick={() => handleRevokeSession(s.UserSessionID)}
                      title={t('profile.revokeSessionBtn')}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}


      {/* Shared Glass Modals */}
      <ConfirmDialogModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        type={confirmConfig.type}
        confirmText={confirmConfig.confirmText}
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />

      <AlertDialogModal
        isOpen={alertConfig.isOpen}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
