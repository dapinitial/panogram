"use client";

import { createContext } from "react";
import { uploadTripPhoto, type UploadPhoto } from "@/lib/trip-media";

/**
 * How Save stores a kept photo. The Studio passes the real upload; the dev page passes a stand-in that
 * stores nothing (LabStudio.tsx), so a save there stops before anything is written.
 */
export const UploadPhotoContext = createContext<UploadPhoto>(uploadTripPhoto);
