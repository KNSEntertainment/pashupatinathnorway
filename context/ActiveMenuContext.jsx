"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { stripLocalePrefix } from "@/lib/roles";

const ActiveMenuContext = createContext({
	activeMenu: "dashboard",
	/** @type {(menu: string) => void} */
	setActiveMenu: () => {},
});

export const useActiveMenu = () => useContext(ActiveMenuContext);

export const ActiveMenuProvider = ({ children }) => {
	const [activeMenu, setActiveMenu] = useState("dashboard");
	const pathname = usePathname();

	useEffect(() => {
		// Strip locale prefix (/en, /no, /ne) before extracting menu segment
		// e.g. /en/dashboard/events => events, /no/dashboard => dashboard
		const normalized = stripLocalePrefix(pathname);
		let menuId = "dashboard";
		if (normalized.startsWith("/dashboard")) {
			const parts = normalized.split("/").filter(Boolean); // ["dashboard", "<section>", ...]
			menuId = parts[1] === "voting" ? "elections" : parts[1] || "dashboard";
		} else if (normalized.startsWith("/profile/messages")) {
			menuId = "messages";
		}
		setActiveMenu(menuId);
	}, [pathname]);

	return <ActiveMenuContext.Provider value={{ activeMenu, setActiveMenu }}>{children}</ActiveMenuContext.Provider>;
};
