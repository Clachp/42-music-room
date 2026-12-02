export type PlaylistAccessContext = {
    playlist: {
        ownerId: string;
        visibility: "PUBLIC" | "PRIVATE";
        editPolicy: "EVERYONE" | "INVITED_ONLY";
        members: { userId: string; role: "VIEWER" | "EDITOR" }[];
    };
    requesterId: string;

 }

export class PlaylistAccessPolicy {

    static canRead(ctx: PlaylistAccessContext): boolean {
        const { playlist, requesterId } = ctx;

        if (playlist.visibility === "PUBLIC") {
            return true;
        }

        if (playlist.ownerId === requesterId) {
            return true;
        }

        const member = playlist.members.find(m => m.userId === requesterId);
        if (member) {
            return true;
        }

        return false;
    }

    static canAddTrack(ctx: PlaylistAccessContext): boolean {
        const { playlist, requesterId } = ctx;

       if (!PlaylistAccessPolicy.canRead(ctx)) {
            return false;
        }

        if (playlist.ownerId === requesterId) {
            return true;
        }

        if (playlist.editPolicy === "EVERYONE") {
            return true;
        }

        const member = playlist.members.find(m => m.userId === requesterId);
        return member?.role === "EDITOR";

    }

    static canRemoveOrReorderTrack(ctx: PlaylistAccessContext): boolean {
        const { playlist, requesterId } = ctx;

        if (playlist.ownerId === requesterId) {
            return true;
        }

        return false;
    }

}