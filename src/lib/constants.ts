import { appConfig } from "@/config/app-config";

export const APP_NAME = appConfig.name;
export const APP_DESCRIPTION = appConfig.description;

export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
