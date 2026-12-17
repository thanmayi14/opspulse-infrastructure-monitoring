import { Router } from 'express';
import makeServiceController from './serviceController.js';
import { authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';

export default function createServiceRouter({ ServiceModel, IncidentModel }) {
  const router = Router();
  const controller = makeServiceController({ ServiceModel, IncidentModel });
  const canManageServices = authorize(USER_ROLES.ADMIN, USER_ROLES.DEVOPS);

  router.get('/', controller.list);
  router.get('/:serviceId', controller.get);
  router.post('/', canManageServices, controller.create);
  router.patch('/:serviceId', canManageServices, controller.update);
  router.delete('/:serviceId', canManageServices, controller.remove);
  router.post('/:serviceId/heartbeat-token', canManageServices, controller.rotateHeartbeatToken);

  return router;
}
