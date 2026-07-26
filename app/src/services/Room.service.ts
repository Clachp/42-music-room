import type {
  CreateRoomRequest,
  OwnedRoomResponse,
  QueueTrackRequest,
  QueueVoteRequest,
  RoomLiveState,
  RoomPlaybackResponse,
  RoomQueueItem,
  RoomSummary
} from '@dto';
import type { Delegation } from '@services/Delegation.service';
import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';

const readJson = async <T,>(response: Response, fallbackMessage: string): Promise<T> => {
  if (!response.ok) {
    throw new Error(fallbackMessage);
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
  const response = await apiFetch(`${API_BASE_URL}/room/visibility`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ roomId, isPublic })
  });

  return readJson(response, 'Failed to update room visibility.');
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

export function subscribeToRoomLiveState(
  roomId: number,
  handlers: {
    onError?: () => void;
    onState: (state: RoomLiveState) => void;
  }
) {
  const params = new URLSearchParams({
    roomId: String(roomId)
  });
  const stream = new EventSource(`${API_BASE_URL}/room/stream?${params.toString()}`, { withCredentials: true });

  stream.onmessage = (event) => {
    handlers.onState(JSON.parse(event.data) as RoomLiveState);
  };
  stream.onerror = () => {
    handlers.onError?.();
  };

  return () => {
    stream.close();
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

  if (!response.ok) {
    throw new Error('Failed to queue track.');
  }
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
