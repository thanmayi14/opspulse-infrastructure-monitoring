function toPublicIncident(incident) {
  const result = incident.toObject ? incident.toObject() : { ...incident };
  delete result.__v;
  return result;
}

export function publishIncidentUpdate(ioRef, incident) {
  if (!ioRef?.current) return;
  ioRef.current.to('workspace').emit('incident:update', toPublicIncident(incident));
}

export async function createIncidentForOutage({
  ServiceModel,
  IncidentModel,
  service,
  ioRef,
  now = new Date(),
}) {
  if (!ServiceModel) throw new Error('ServiceModel is required to create an incident');
  const serviceId = service._id;
  const existing = await IncidentModel.findOne({ service: serviceId, isActive: true });
  if (existing) return { incident: existing, created: false };

  // Reserve a durable deletion fence before inserting the cross-collection reference.
  const serviceWithIncidentHistory = await ServiceModel.findOneAndUpdate(
    { _id: serviceId, status: 'down' },
    { $set: { hasIncidentHistory: true } },
    { returnDocument: 'after' },
  );
  if (!serviceWithIncidentHistory) return { incident: null, created: false };

  try {
    const incident = await IncidentModel.create({
      service: serviceId,
      status: 'open',
      isActive: true,
      openedAt: now,
      auditEvents: [{
        action: 'outage_detected',
        actor: null,
        actorType: 'system',
        timestamp: now,
        details: `Heartbeat expired at ${now.toISOString()}`,
      }],
    });
    publishIncidentUpdate(ioRef, incident);
    return { incident, created: true };
  } catch (error) {
    if (error.code !== 11000) throw error;

    const existing = await IncidentModel.findOne({ service: serviceId, isActive: true });
    if (!existing) throw error;
    return { incident: existing, created: false };
  }
}

export async function acknowledgeIncident({
  IncidentModel,
  incidentId,
  actorId,
  actorRole,
  ioRef,
  now = new Date(),
}) {
  const incident = await IncidentModel.findOneAndUpdate(
    { _id: incidentId, isActive: true, status: 'open' },
    {
      $set: { status: 'acknowledged', acknowledgedAt: now },
      $push: {
        auditEvents: {
          action: 'acknowledged',
          actor: actorId,
          actorType: 'user',
          timestamp: now,
          details: `Acknowledged by ${actorRole}`,
        },
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (incident) publishIncidentUpdate(ioRef, incident);
  return incident;
}

export async function assignIncident({
  IncidentModel,
  incidentId,
  assigneeId,
  assigneeEmail,
  actorId,
  actorRole,
  ioRef,
  now = new Date(),
}) {
  const incident = await IncidentModel.findOneAndUpdate(
    { _id: incidentId, isActive: true, status: { $in: ['open', 'acknowledged'] } },
    {
      $set: { assignee: assigneeId },
      $push: {
        auditEvents: {
          action: 'assigned',
          actor: actorId,
          actorType: 'user',
          timestamp: now,
          details: `Assigned to ${assigneeEmail} by ${actorRole}`,
        },
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (incident) publishIncidentUpdate(ioRef, incident);
  return incident;
}

export async function resolveIncident({
  IncidentModel,
  incidentId,
  resolutionNote,
  actorId,
  actorRole,
  ioRef,
  now = new Date(),
}) {
  const incident = await IncidentModel.findOneAndUpdate(
    { _id: incidentId, isActive: true, status: { $in: ['open', 'acknowledged'] } },
    {
      $set: {
        status: 'resolved',
        isActive: false,
        resolvedAt: now,
        resolutionNote,
      },
      $push: {
        auditEvents: {
          action: 'resolved',
          actor: actorId,
          actorType: 'user',
          timestamp: now,
          details: resolutionNote,
        },
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (incident) publishIncidentUpdate(ioRef, incident);
  return incident;
}
