import { IsBoolean, IsISO8601, IsOptional } from 'class-validator';
import { ToBoolean } from '../../common/transformers';
import type { ReadinessCode } from '../readiness';

export class ReadinessQueryDto {
  /** Booking with a company driver (then no driving licence is needed). Default false. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  withDriver?: boolean = false;

  /** Planned rental end (ISO 8601). Documents must stay valid until then. Default: now. @example "2026-12-14T09:00:00+07:00" */
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}

export class ReadinessIssueDto {
  code: ReadinessCode;
  /** Ready-to-show English message. */
  message: string;
}

export class ReadinessDto {
  /** true when nothing is missing. */
  ready: boolean;
  withDriver: boolean;
  /** Calendar date (app timezone) the documents were checked against. */
  checkedThrough: string;
  missing: ReadinessIssueDto[];
}
