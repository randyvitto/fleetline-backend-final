import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CarsService } from './cars.service';
import { CarDetailQueryDto, CarSearchQueryDto } from './dto/car-query.dto';
import { CarDetailDto, CarSearchResponseDto } from './dto/car.dto';

const FILTERS =
  'Dates first: startDate and endDate are required (not in the past, max 30 days). ' +
  'Filters: `seats` (minimum), `transmission`, `size`, `fuelType`, `maxBudget` (the car rental for the ' +
  'whole period = daily price x days; the driver fee and the deposit are not counted). ' +
  'With `withDriver=true` every quote includes the driver fee and a free driver is required. Cheapest first.';

@ApiTags('cars')
@Controller('cars')
export class CarsController {
  constructor(private readonly cars: CarsService) {}

  @Get()
  @ApiOperation({
    summary: 'All cars matching the filters for a period, with available true/false and a quote',
    description: `${FILTERS} Taken cars are included with \`available: false\` (e.g. to show them greyed out).`,
  })
  list(@Query() query: CarSearchQueryDto): Promise<CarSearchResponseDto> {
    return this.cars.search(query, false);
  }

  /** Declared before :id so "available" is not parsed as an id. */
  @Get('available')
  @ApiOperation({
    summary: 'Only the cars free for the period, with a quote each',
    description: `${FILTERS} Empty when withDriver=true and no driver is free.`,
  })
  available(@Query() query: CarSearchQueryDto): Promise<CarSearchResponseDto> {
    return this.cars.search(query, true);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One car; add startDate + endDate to get availability and a quote' })
  @ApiNotFoundResponse({ description: 'Unknown or inactive car' })
  detail(@Param('id', ParseIntPipe) id: number, @Query() query: CarDetailQueryDto): Promise<CarDetailDto> {
    return this.cars.detail(id, query);
  }
}
