import { Router } from 'express';
import serviceCategoryMappingController from '../controllers/service-category-mapping.controller.js';
import validate from '../../../shared/middleware/validate.js';
import authenticate from '../../../shared/middleware/authenticate.js';
import { authorizePermissions, denyTenantActor } from '../../../shared/middleware/authorize.js';
import { createCategoryMappingSchema, updateCategoryMappingSchema } from '../validators/service-category-mapping.validator.js';

const router = Router();

router.use(authenticate);

// GET /api/category-mappings
router.get('/', authorizePermissions('Service.Read', 'Department.Read', 'Catalog.Config', 'Issue.Create'), serviceCategoryMappingController.getMappings);

// GET /api/category-mappings/:id
router.get('/:id', authorizePermissions('Service.Read', 'Department.Read', 'Catalog.Config'), serviceCategoryMappingController.getMappingById);

// POST /api/category-mappings
router.post('/', denyTenantActor, authorizePermissions('Service.Update', 'Department.Update', 'Department.Manage', 'Catalog.Config'), validate(createCategoryMappingSchema), serviceCategoryMappingController.createMapping);

// PUT /api/category-mappings/:id
router.put('/:id', denyTenantActor, authorizePermissions('Service.Update', 'Department.Update', 'Department.Manage', 'Catalog.Config'), validate(updateCategoryMappingSchema), serviceCategoryMappingController.updateMapping);

// PATCH /api/category-mappings/:id/status
router.patch('/:id/status', denyTenantActor, authorizePermissions('Service.Update', 'Department.Update', 'Department.Manage', 'Catalog.Config'), serviceCategoryMappingController.updateStatus);

// DELETE /api/category-mappings/:id
router.delete('/:id', denyTenantActor, authorizePermissions('Service.Update', 'Department.Update', 'Department.Manage', 'Catalog.Config'), serviceCategoryMappingController.deleteMapping);

export default router;
