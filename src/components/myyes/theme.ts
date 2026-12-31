"use client";

import { createContext, useContext } from "react";

/** Whether the dark theme is on, for dialogs and notices that open outside the page. */
export const DarkTheme = createContext(false);
export const useDark = () => useContext(DarkTheme);
