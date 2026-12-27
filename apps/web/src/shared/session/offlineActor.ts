"use client";

import { useSyncExternalStore } from "react";

const KEY = "power-paint:offline-actor";

export const setOfflineActor = (id: string | null) => {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    // Браузер может отключить хранение данных сайта.
  }
};

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

const subscribe = (update: () => void) => {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
};

export const useOfflineActor = () => useSyncExternalStore(subscribe, read, () => null);
