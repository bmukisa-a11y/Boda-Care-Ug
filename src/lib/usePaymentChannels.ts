import { useState, useEffect } from 'react';
import { PaymentChannel } from '../types';
import { storage } from './storage';

/**
 * Subscribes a React component to live active/all payment channels stored in the backend database.
 * Automatically refreshes whenever Super Admin updates Payment Settings or directory sync completes.
 */
export function usePaymentChannels(activeOnly: boolean = true): PaymentChannel[] {
  const [channels, setChannels] = useState<PaymentChannel[]>(() =>
    storage.getPaymentChannels(activeOnly)
  );

  useEffect(() => {
    const updateFromCache = () => {
      setChannels(storage.getPaymentChannels(activeOnly));
    };

    window.addEventListener('bodacare:directory-updated', updateFromCache);
    storage.refreshPaymentChannelsFromServer().then(() => {
      updateFromCache();
    });

    return () => {
      window.removeEventListener('bodacare:directory-updated', updateFromCache);
    };
  }, [activeOnly]);

  return channels;
}

export function getChannelAccent(ch: PaymentChannel) {
  const upper = (ch.providerName || '').toUpperCase();
  if (upper.includes('MTN')) {
    return {
      shortLabel: 'MTN',
      singleChar: 'M',
      cardBg: 'bg-amber-50/70',
      darkCardBorder: 'border-amber-400/40',
      lightCardBorder: 'border-amber-300',
      badgeBg: 'bg-amber-400 text-slate-950',
      buttonClass: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
      textAccent: 'text-amber-300',
      lightTextAccent: 'text-amber-900',
      ringActive: 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-400',
      checkColor: 'text-amber-600',
    };
  }
  if (upper.includes('AIRTEL')) {
    return {
      shortLabel: 'AIR',
      singleChar: 'A',
      cardBg: 'bg-rose-50/70',
      darkCardBorder: 'border-rose-500/40',
      lightCardBorder: 'border-rose-300',
      badgeBg: 'bg-rose-600 text-white',
      buttonClass: 'bg-rose-600 hover:bg-rose-500 text-white',
      textAccent: 'text-rose-300',
      lightTextAccent: 'text-rose-900',
      ringActive: 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500',
      checkColor: 'text-rose-600',
    };
  }
  if (ch.paymentType === 'bank_account') {
    return {
      shortLabel: 'BNK',
      singleChar: 'B',
      cardBg: 'bg-indigo-50/70',
      darkCardBorder: 'border-indigo-400/40',
      lightCardBorder: 'border-indigo-300',
      badgeBg: 'bg-indigo-600 text-white',
      buttonClass: 'bg-indigo-600 hover:bg-indigo-500 text-white',
      textAccent: 'text-indigo-300',
      lightTextAccent: 'text-indigo-900',
      ringActive: 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500',
      checkColor: 'text-indigo-600',
    };
  }
  return {
    shortLabel: (ch.providerName || 'PAY').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'PAY',
    singleChar: (ch.providerName || 'P').trim().charAt(0).toUpperCase() || 'P',
    cardBg: 'bg-teal-50/70',
    darkCardBorder: 'border-teal-400/40',
    lightCardBorder: 'border-teal-300',
    badgeBg: 'bg-teal-600 text-white',
    buttonClass: 'bg-teal-600 hover:bg-teal-500 text-white',
    textAccent: 'text-teal-300',
    lightTextAccent: 'text-teal-900',
    ringActive: 'border-teal-500 bg-teal-50/70 ring-2 ring-teal-500',
    checkColor: 'text-teal-600',
  };
}

export function formatPaymentChannelsSummary(channels: PaymentChannel[]): string {
  if (!channels || channels.length === 0) {
    return 'No active payment channels configured';
  }
  return channels
    .map((ch) => {
      const bankPart = ch.bankName ? ` (${ch.bankName})` : '';
      return `${ch.providerName}${bankPart}: ${ch.accountNumber} (${ch.accountName})`;
    })
    .join(' · ');
}
