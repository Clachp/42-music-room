import { z } from "zod";

const visibility = z.enum(["PUBLIC", "FRIENDS_ONLY"]);

const updateProfile = z.object({
    name: z.string().trim().min(1, "Name is required").max(50, "Name must not exceed 50 characters"),
    location: z.string().trim().max(120, "Location must not exceed 120 characters"),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    musicPreferences: z.array(z.string().trim().min(1)).max(10, "You can select up to 10 genres")
        .refine((genres) => new Set(genres).size === genres.length, {
            message: "Duplicate genres are not allowed",
        }),
    locationVisibility: visibility,
    musicPreferencesVisibility: visibility,
    roomVisibility: visibility,
    playlistsVisibility: visibility,
    friendsVisibility: visibility,
});

const profileSchemas = {
    updateProfile,
};

export type ProfileFieldVisibilityInput = z.infer<typeof visibility>;
export type UpdateProfileInput = z.infer<typeof updateProfile>;

export default profileSchemas;
