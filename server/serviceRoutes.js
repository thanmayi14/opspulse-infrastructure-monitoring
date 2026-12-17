
import { Router } from 'express';
import makeServiceController from './serviceController.js';
import { authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';

export default function createServiceRouter({
  ServiceModel,
  IncidentModel,
  RunbookModel,
}) {
  const router = Router();

  const controller = makeServiceController({
    ServiceModel,
    IncidentModel,
    RunbookModel,
  });

  const canManageServices = authorize(
    USER_ROLES.ADMIN,
    USER_ROLES.DEVOPS,
  );

  router.get('/', controller.list);

  router.get('/:serviceId/dependencies', controller.listDependencies);
  router.put('/:serviceId/dependencies', canManageServices, controller.setDependencies);
  router.patch('/:serviceId/dependencies', canManageServices, controller.setDependencies);
  router.post('/:serviceId/dependencies/:dependencyId', canManageServices, controller.addDependency);
  router.delete('/:serviceId/dependencies/:dependencyId', canManageServices, controller.removeDependency);

  router.get('/:serviceId', controller.get);
  router.post('/', canManageServices, controller.create);
  router.patch('/:serviceId', canManageServices, controller.update);
  router.delete('/:serviceId', canManageServices, controller.remove);

  router.post(
    '/:serviceId/heartbeat-token',
    canManageServices,
    controller.rotateHeartbeatToken,
  );

  return router;
}
