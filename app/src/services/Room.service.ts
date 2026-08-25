import type {
  CreateRoomRequest,
  OwnedRoomResponse,
  QueueTrackRequest,
  QueueVoteRequest,
  RoomLiveState,
  RoomPlaybackResponse,
  RoomQueueItem,
  RoomSummary,
  UpdateRoomSettingsRequest
} from '@dto';
import type { Delegation } from '@services/Delegation.service';
import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';
import { createAuthedEventSource } from './eventSource';

const readJson = async <T,>(response: Response, fallbackMessage: string): Promise<T> => {
  if (!response.ok) {
    let serverMessage: string | undefined;
    try {
      const body = (await response.json()) as { error?: string; message?: string };
      serverMessage = body.error || body.message;
    } catch {}
    throw new Error(serverMessage || fallbackMessage);
  }

  return response.json() as Promise<T>;
};

export async function getOwnedRoom(): Promise<OwnedRoomResponse> {
  const response = await apiFetch(`${API_BASE_URL}/room`);
  return readJson(response, 'Failed to fetch owned room.');
}

export async function getRooms(): Promise<RoomSummary[]> {
  const response = await apiFetch(`${API_BASE_URL}/rooms`);
  return readJson(response, 'Failed to fetch rooms.');
}

export async function joinRoom(roomId: number): Promise<Delegation | null> {
  const response = await apiFetch(`${API_BASE_URL}/room/join`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ roomId })
  });

  return readJson(response, 'Failed to join room.');
}

export async function updateRoomVisibility(roomId: number, isPublic: boolean): Promise<RoomSummary> {
  return updateRoomSettings({ roomId, isPublic });
}

export async function updateRoomSettings(payload: UpdateRoomSettingsRequest): Promise<RoomSummary> {
  const response = await apiFetch(`${API_BASE_URL}/room/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return readJson(response, 'Failed to update room settings.');
}

export async function createRoom(payload: CreateRoomRequest): Promise<RoomSummary> {
  const response = await apiFetch(`${API_BASE_URL}/room`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return readJson(response, 'Failed to create room.');
}

export async function fetchRoomLiveState(
  roomId: number,
  userId: string
): Promise<RoomLiveState | null> {
  const params = new URLSearchParams({
    roomId: String(roomId),
    userId
  });
  const response = await apiFetch(`${API_BASE_URL}/room?${params.toString()}`);

  if (!response.ok) {
    return null;
  }

  return response.json() as Promise<RoomLiveState>;
}

export function subscribeToRoomLiveState(
  roomId: number,
  handlers: {
    onError?: () => void;
    onState: (state: RoomLiveState) => void;
  }
) {
  let isClosed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let stream: any = null;

  const connect = () => {
    if (isClosed) return;

    const params = new URLSearchParams({
      roomId: String(roomId)
    });

    stream = createAuthedEventSource(`${API_BASE_URL}/room/stream?${params.toString()}`);

    stream.onmessage = (event :any) => {
      if (isClosed) return;
      try {
        const state = JSON.parse(event.data) as RoomLiveState;
        handlers.onState(state);
      } catch (err) {
        console.error('Failed to parse SSE payload:', err);
      }
    };

    stream.onerror = () => {
      if (isClosed) return;
      handlers.onError?.();

      if (stream && stream.readyState === EventSource.CLOSED) {
        stream.close();
        stream = null;
        retryTimer = setTimeout(connect, 2000);
      }
    };
  };

  connect();

  return () => {
    isClosed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (stream) stream.close();
  };
}

export async function queueTrack(payload: QueueTrackRequest): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/queue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  await readJson(response, 'Failed to queue track.');
}

export async function voteOnQueueItem(payload: QueueVoteRequest): Promise<RoomQueueItem[]> {
  const response = await apiFetch(`${API_BASE_URL}/vote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return readJson(response, 'Unable to update the vote.');
}

export async function updateLiveLocation(latitude: number, longitude: number): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/room/location`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ latitude, longitude })
  });

  await readJson(response, 'Unable to update your live location.');
}

export async function playRoomPlayback(roomId: number): Promise<RoomPlaybackResponse> {
  const response = await apiFetch(`${API_BASE_URL}/playback/play`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      roomId
    })
  });

  return readJson(response, 'Unable to update the room playback state.');
}

export async function playNextRoomTrack(roomId: number): Promise<RoomPlaybackResponse> {
  const response = await apiFetch(`${API_BASE_URL}/playback/next`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      roomId
    })
  });

  return readJson(response, 'Unable to update the room playback state.');
}
