import { Router } from 'express';
import makeRunbookController from './runbookController.js';
import { authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';

export default function createRunbookRouter({ RunbookModel, ServiceModel }) {
  const router = Router();
  const controller = makeRunbookController({ RunbookModel, ServiceModel });
  const canManageRunbooks = authorize(USER_ROLES.ADMIN, USER_ROLES.DEVOPS);

  router.get('/', controller.list);
  router.get('/service/:serviceId', controller.forService);
  router.get('/incident/:incidentId', controller.forIncident);
  router.get('/:runbookId', controller.get);
  router.post('/', canManageRunbooks, controller.create);
  router.patch('/:runbookId', canManageRunbooks, controller.update);
  router.delete('/:runbookId', canManageRunbooks, controller.remove);

  return router;
}
