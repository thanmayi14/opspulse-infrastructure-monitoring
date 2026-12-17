import { Router } from 'express';
import makeIncidentController from './incidentController.js';
import { authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';

export default function createIncidentRouter({ IncidentModel, UserModel, ioRef }) {
  const router = Router();
  const controller = makeIncidentController({ IncidentModel, UserModel, ioRef });
  const responders = authorize(USER_ROLES.ADMIN, USER_ROLES.DEVOPS);

  router.get('/', controller.list);
  router.get('/:incidentId', controller.get);
  router.post('/:incidentId/acknowledge', responders, controller.acknowledge);
  router.post('/:incidentId/assign', responders, controller.assign);
  router.post('/:incidentId/resolve', responders, controller.resolve);

  return router;
}
