
<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\ActivityController;
use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AdminAssistantController;
use App\Http\Controllers\Api\AdminBackupController;
use App\Http\Controllers\Api\AdminCancellationRequestController;
use App\Http\Controllers\Api\AdminOfferController;
use App\Http\Controllers\Api\AdminRefundController;
use App\Http\Controllers\Api\AdminReportController;
use App\Http\Controllers\Api\AmenityController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AvailabilityController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\ContactController;
use App\Http\Controllers\Api\CustomerAssistantController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DashboardGraphInsightController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PhoneNumberController;
use App\Http\Controllers\Api\ServiceController;
use App\Http\Controllers\Api\ServiceReviewController;
use App\Http\Controllers\Api\SiteUpdateController;
use App\Http\Controllers\Api\SystemStatusController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Authenticated user
Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user()->accountPayload();
});

Route::middleware('auth:sanctum')->prefix('account')->group(function () {
    Route::put('/profile', [AccountController::class, 'updateProfile'])
        ->middleware('throttle:10,1');
    Route::put('/password', [AccountController::class, 'changePassword'])
        ->middleware('throttle:5,1');

    Route::get('/phone-numbers', [PhoneNumberController::class, 'index']);
    Route::post('/phone-numbers', [PhoneNumberController::class, 'store'])
        ->middleware('throttle:10,1');
    Route::put('/phone-numbers/{phoneNumber}', [PhoneNumberController::class, 'update'])
        ->middleware('throttle:10,1');
    Route::delete('/phone-numbers/{phoneNumber}', [PhoneNumberController::class, 'destroy']);
    Route::post('/phone-numbers/{phoneNumber}/verification', [PhoneNumberController::class, 'sendVerification'])
        ->middleware('throttle:3,1');
    Route::post('/phone-numbers/{phoneNumber}/verification/confirm', [PhoneNumberController::class, 'confirmVerification'])
        ->middleware('throttle:10,1');
});

Route::post('/forgot-password', [AccountController::class, 'sendPasswordResetCode'])
    ->middleware('throttle:3,1');

Route::post('/reset-password', [AccountController::class, 'resetPassword'])
    ->middleware('throttle:10,1');

// Registration and email verification
Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:5,1');

Route::post('/verify-otp', [AuthController::class, 'verifyOtp'])
    ->middleware('throttle:10,1');

Route::post('/resend-otp', [AuthController::class, 'resendOtp'])
    ->middleware('throttle:3,1');

// Login and logout
Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:20,1');

Route::post('/logout', [AuthController::class, 'logout'])
    ->middleware('auth:sanctum');

// Booking and demo payment flow
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);

    Route::get('/bookings', [BookingController::class, 'index']);
    Route::post('/bookings', [BookingController::class, 'store'])
        ->middleware('throttle:10,1');
    Route::get('/bookings/{reference}', [BookingController::class, 'show']);
    Route::post('/bookings/{reference}/cancel', [BookingController::class, 'cancel'])
        ->middleware('throttle:10,1');
    Route::post('/bookings/{reference}/cancel-request', [BookingController::class, 'requestCancellation'])
        ->middleware('throttle:5,1');

    Route::post('/customer-assistant/chat', [CustomerAssistantController::class, 'chat'])
        ->middleware('throttle:10,1');

    Route::get('/payments/{reference}/status', [PaymentController::class, 'status']);
    Route::post('/payments/{reference}/confirm', [PaymentController::class, 'confirm'])
        ->middleware('throttle:10,1');
});

Route::get('/payments/{reference}/public-status', [PaymentController::class, 'publicStatus'])
    ->middleware('throttle:30,1');

// Public activity (add-ons) catalog
Route::get('/activities', [ActivityController::class, 'index']);
Route::get('/updates', [SiteUpdateController::class, 'index']);

// Public service routes
Route::get('/services', [ServiceController::class, 'index']);
Route::get('/services/availability', [AvailabilityController::class, 'range'])
    ->middleware('throttle:30,1');
Route::get('/services/blocked-dates', [AvailabilityController::class, 'blockedDatesForAllServices'])
    ->middleware('throttle:30,1');
Route::get('/services/{service}/blocked-dates', [AvailabilityController::class, 'blockedDates'])
    ->middleware('throttle:30,1');
Route::get('/services/{id}', [ServiceController::class, 'show']);
Route::get('/services/{id}/reviews', [ServiceReviewController::class, 'index']);
Route::get('/services/{id}/can-review', [ServiceReviewController::class, 'canReview'])
    ->middleware('auth:sanctum');

// Authenticated review management
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/services/{id}/reviews', [ServiceReviewController::class, 'store'])
        ->middleware('throttle:5,1');
    Route::put('/reviews/{id}', [ServiceReviewController::class, 'update'])
        ->middleware('throttle:5,1');
    Route::delete('/reviews/{id}', [ServiceReviewController::class, 'destroy']);
});

Route::post('/page-views', [DashboardController::class, 'trackPageView'])
    ->middleware('throttle:60,1');

// Admin-only service management
Route::middleware(['auth:sanctum', 'admin'])->group(function () {
    Route::get('/system/status', SystemStatusController::class);

    Route::get('/admin/amenities', [AmenityController::class, 'index']);
    Route::post('/admin/amenities', [AmenityController::class, 'store']);
    Route::put('/admin/amenities/{amenity}', [AmenityController::class, 'update']);
    Route::delete('/admin/amenities/{amenity}', [AmenityController::class, 'destroy']);

    Route::get('/admin/activities', [ActivityController::class, 'adminIndex']);
    Route::post('/admin/activities', [ActivityController::class, 'store']);
    Route::put('/admin/activities/{activity}', [ActivityController::class, 'update']);
    Route::patch('/admin/activities/{activity}/status', [ActivityController::class, 'updateStatus']);
    Route::delete('/admin/activities/{activity}', [ActivityController::class, 'destroy']);

    Route::get('/admin/updates', [SiteUpdateController::class, 'adminIndex']);
    Route::post('/admin/updates', [SiteUpdateController::class, 'store']);
    Route::post('/admin/updates/{siteUpdate}', [SiteUpdateController::class, 'update']);
    Route::patch('/admin/updates/{siteUpdate}/status', [SiteUpdateController::class, 'updateStatus']);
    Route::delete('/admin/updates/{siteUpdate}', [SiteUpdateController::class, 'destroy']);

    Route::get('/activity-logs/summary', [ActivityLogController::class, 'summary']);
    Route::get('/activity-logs/export', [ActivityLogController::class, 'export']);
    Route::get('/activity-logs', [ActivityLogController::class, 'index']);

    Route::get('/backups', [AdminBackupController::class, 'index']);
    Route::post('/backups', [AdminBackupController::class, 'store'])
        ->middleware('throttle:3,1');
    Route::get('/backups/{filename}/download', [AdminBackupController::class, 'download'])
        ->middleware('throttle:10,1');

    Route::get('/assistant/status', [AdminAssistantController::class, 'status']);
    Route::post('/assistant/chat', [AdminAssistantController::class, 'chat'])
        ->middleware('throttle:10,1');

    Route::get('/dashboard', [DashboardController::class, 'summary']);
    Route::get('/dashboard/action-center', [DashboardController::class, 'actionCenterSummary']);
    Route::get('/dashboard/forecast', [DashboardController::class, 'forecast']);
    Route::post('/dashboard/graph-insight', DashboardGraphInsightController::class)
        ->middleware('throttle:30,1');
    Route::get('/admin/offers', AdminOfferController::class);
    Route::get('/reports/tickets/{reference}', [AdminReportController::class, 'verifyTicket'])
        ->where('reference', '[A-Za-z0-9-]{1,40}');
    Route::get('/reports/revenue-comparison', [AdminReportController::class, 'revenueComparison']);
    Route::get('/reports/export', [AdminReportController::class, 'export']);
    Route::get('/reports', [AdminReportController::class, 'index']);
    Route::get('/reports/contacts/unread-count', [AdminReportController::class, 'unreadContactCount']);
    Route::get('/reports/schedules', [AdminReportController::class, 'schedules']);
    Route::post('/reports/schedules', [AdminReportController::class, 'schedule']);
    Route::delete('/reports/schedules/{id}', [AdminReportController::class, 'deleteSchedule']);
    Route::patch('/reports/contacts/{id}/read', [AdminReportController::class, 'markContactRead']);
    Route::patch('/cancellation-requests/{id}/approve', [AdminCancellationRequestController::class, 'approve']);
    Route::patch('/cancellation-requests/{id}/reject', [AdminCancellationRequestController::class, 'reject']);
    Route::patch('/cancellation-requests/{id}/refund', [AdminCancellationRequestController::class, 'markRefunded']);
    Route::get('/cancellation-requests/{id}/proof', [AdminCancellationRequestController::class, 'proof']);
    Route::get('/payments/{reference}/refunds', [AdminRefundController::class, 'index']);
    Route::post('/payments/{reference}/refunds', [AdminRefundController::class, 'store']);

    Route::post('/services', [ServiceController::class, 'store']);
    Route::put('/services/{id}', [ServiceController::class, 'update']);
    Route::patch('/services/{id}/price', [ServiceController::class, 'adjustPrice']);
    Route::patch('/services/{id}/status', [ServiceController::class, 'updateStatus']);
    Route::delete('/services/{id}', [ServiceController::class, 'destroy']);

    Route::patch('/reviews/{id}/status', [ServiceReviewController::class, 'setStatus']);
});

// Contact form
Route::post('/contact', ContactController::class)
    ->middleware('throttle:5,1');
