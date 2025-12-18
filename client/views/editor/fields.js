import { createBasicFields } from './fields/basic.js';
import { createEnumFields } from './fields/enum.js';
import { createIconFields } from './fields/icons.js';
import { createImageFields } from './fields/images.js';

export function createFieldRenderers(deps = {}) {
  const { fieldText, fieldTextarea, fieldSelect } = createBasicFields(deps);
  const { fieldEnum, fieldGrid } = createEnumFields({ ...deps, fieldSelect });
  const { fieldIconPicker } = createIconFields(deps);
  const { fieldImage, fieldTitleBgImage, fieldImages } = createImageFields(deps);

  return {
    fieldText,
    fieldTextarea,
    fieldEnum,
    fieldGrid,
    fieldIconPicker,
    fieldImage,
    fieldTitleBgImage,
    fieldImages,
  };
}





