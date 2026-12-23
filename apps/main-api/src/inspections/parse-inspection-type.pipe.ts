import { BadRequestException, PipeTransform } from '@nestjs/common';
import { INSPECTION_TYPES, InspectionType } from '../common/enums';

export class ParseInspectionTypePipe implements PipeTransform<string, InspectionType> {
  transform(value: string): InspectionType {
    if ((INSPECTION_TYPES as readonly string[]).includes(value)) return value as InspectionType;
    throw new BadRequestException(`type must be one of ${INSPECTION_TYPES.join(', ')}`);
  }
}
