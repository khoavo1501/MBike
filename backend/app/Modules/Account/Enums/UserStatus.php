<?php

namespace App\Modules\Account\Enums;

enum UserStatus: string
{
    case Active = 'active';
    case Locked = 'locked';
    case PendingVerification = 'pending_verification';
}
