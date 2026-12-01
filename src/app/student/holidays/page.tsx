import { HolidaysView } from "@/components/templates/HolidaysView";
import { HolidayService } from "@/services/school.service";

export const dynamic = "force-dynamic";

export default async function StudentHolidaysPage() {
  const holidays = await HolidayService.list();
  return <HolidaysView portal="student" initialHolidays={holidays} />;
}
