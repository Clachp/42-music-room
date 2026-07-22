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

const API_BASE_URL = 'http://localhost:4000';

const readJson = async <T,>(response: Response, fallbackMessage: string): Promise<T> => {
  if (!response.ok) {
    throw new Error(fallbackMessage);
  }

  return response.json() as Promise<T>;
};

export async function getOwnedRoom(userId: string): Promise<OwnedRoomResponse> {
  const response = await fetch(`${API_BASE_URL}/room?userId=${userId}`);
  return readJson(response, 'Failed to fetch owned room.');
}

export async function getRooms(userId: string): Promise<RoomSummary[]> {
  const response = await fetch(`${API_BASE_URL}/rooms?userId=${userId}`, { credentials: 'include' });
  return readJson(response, 'Failed to fetch rooms.');
}

export async function joinRoom(roomId: number): Promise<Delegation | null> {
  const response = await fetch(`${API_BASE_URL}/room/join`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ roomId })
  });

  return readJson(response, 'Failed to join room.');
}

export async function updateRoomVisibility(roomId: number, isPublic: boolean): Promise<RoomSummary> {
  const response = await fetch(`${API_BASE_URL}/room/visibility`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ roomId, isPublic })
  });

  return readJson(response, 'Failed to update room visibility.');
}

export async function createRoom(payload: CreateRoomRequest): Promise<RoomSummary> {
  const response = await fetch(`${API_BASE_URL}/room`, {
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
  userId: string,
  handlers: {
    onError?: () => void;
    onState: (state: RoomLiveState) => void;
  }
) {
  const params = new URLSearchParams({
    roomId: String(roomId),
    userId
  });
  const stream = new EventSource(`${API_BASE_URL}/room/stream?${params.toString()}`);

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
  const response = await fetch(`${API_BASE_URL}/queue`, {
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
  const response = await fetch(`${API_BASE_URL}/vote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return readJson(response, 'Unable to update the vote.');
}

export async function playRoomPlayback(roomId: number, userId: string): Promise<RoomPlaybackResponse> {
  const response = await fetch(`${API_BASE_URL}/playback/play`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      roomId,
      userId
    })
  });

  return readJson(response, 'Unable to update the room playback state.');
}

export async function playNextRoomTrack(
  roomId: number,
  userId: string
): Promise<RoomPlaybackResponse> {
  const response = await fetch(`${API_BASE_URL}/playback/next`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      roomId,
      userId
    })
  });

  return readJson(response, 'Unable to update the room playback state.');
}
