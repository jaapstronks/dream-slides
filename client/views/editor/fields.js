import { createBasicFields } from './fields/basic.js';
import { createBackgroundFields } from './fields/background.js';
import { createEnumFields } from './fields/enum.js';
import { createIconFields } from './fields/icons.js';
import { createImageFields } from './fields/images.js';

export function createFieldRenderers(deps = {}) {
  const { fieldText, fieldNumber, fieldTextarea, fieldSelect } = createBasicFields(deps);
  const { fieldEnum, fieldGrid } = createEnumFields({ ...deps, fieldSelect });
  const { fieldBackground } = createBackgroundFields(deps);
  const { fieldIconPicker } = createIconFields(deps);
  const { fieldImage, fieldTitleBgImage, fieldImages } = createImageFields(deps);

  return {
    fieldText,
    fieldNumber,
    fieldTextarea,
    fieldEnum,
    fieldGrid,
    fieldBackground,
    fieldIconPicker,
    fieldImage,
    fieldTitleBgImage,
    fieldImages,
  };
}






