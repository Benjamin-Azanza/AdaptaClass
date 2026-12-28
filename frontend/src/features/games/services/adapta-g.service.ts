import Pusher from 'pusher-js';
import api from '../../../services/api';

export interface CreateRoomOptions {
  // Number of questions for the kahoot rounds.
  questionCount: number;
  mode?: 'NORMAL' | 'DINERO';
  miniGameRoute?: string;
  miniGameDuration?: number;
  // Paralelo scope for the question pool. Omit / undefined for "General".
  paraleloId?: string;
  // How many questions to inject into the minigame (0 = none on screen).
  gameQuestionCount?: number;
}

/** A room question as students see it: without the correct answer. */
export interface RoomQuestion {
  index: number;
  texto: string;
  opciones: string[];
}

/** Private channel of a room; the API only signs for its teacher and players. */
export const roomChannel = (pin: string) => `private-room-${pin}`;

export const createRoomPusher = (key: string, cluster: string) =>
  new Pusher(key, {
    cluster,
    channelAuthorization: {
      customHandler: ({ socketId, channelName }, callback) => {
        api
          .post<{ auth: string }>('/adapta-g/pusher-auth', {
            socket_id: socketId,
            channel_name: channelName,
          })
          .then((res) => callback(null, res.data))
          .catch((error: Error) => callback(error, null));
      },
    },
  });

export const adaptaGService = {
  createRoom: (opts: CreateRoomOptions) => api.post('/adapta-g/create', opts),
  
  joinRoom: (pin: string) => 
    api.post(`/adapta-g/${pin}/join`),
  
  startMiniGame: (pin: string) =>
    api.post(`/adapta-g/${pin}/start-minigame`),

  miniGameTick: (pin: string, question_id: string, answer: string) =>
    api.post(`/adapta-g/${pin}/minigame-tick`, { question_id, answer }),

  startNextQuestion: (pin: string) => 
    api.post(`/adapta-g/${pin}/start-question`),
  
  answerQuestion: (pin: string, answerIndex: number) => 
    api.post(`/adapta-g/${pin}/answer`, { answerIndex }),

  getRoomState: (pin: string) =>
    api.get(`/adapta-g/${pin}`),
};
