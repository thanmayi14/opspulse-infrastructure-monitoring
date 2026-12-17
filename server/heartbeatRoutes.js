import { Router } from 'express';
import makeServiceController from './serviceController.js';

export default function createHeartbeatRouter({ ServiceModel }) {
  const router = Router();
  const controller = makeServiceController({ ServiceModel });

  router.post('/', controller.heartbeat);
  return router;
}
