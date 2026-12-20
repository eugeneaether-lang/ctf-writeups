<?php

namespace App\Http\Controllers;

use App\Shift\Reconstruction;
use DomainException;
use Illuminate\Http\Request;
use function Klyuchnitsa\Registry\input;

class ShiftController extends Controller
{
    private function archive(): array
    {
        $caseKey = config('app.key');
        return require database_path('shift.php');
    }

    public function export()
    {
        return response()->json($this->archive(), 200, [
            'Content-Disposition' => 'attachment; filename="shift-214.json"',
            'Cache-Control' => 'no-store',
        ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    }

    public function desk(Request $request)
    {
        $archive = $this->archive();
        $draft = $request->session()->get('shift', []);
        $snapshot = $draft['snapshot'] ?? array_key_first($archive['snapshots']);
        $steps = $draft['steps'] ?? [];
        $replay = new Reconstruction($archive, $snapshot, $steps);
        $tab = input($request->query(), 'tab');
        $tab = in_array($tab, ['restore', 'balance'], true) ? $tab : 'papers';
        $error = null;
        $proposal = $draft['accepted'] ?? [];

        if ($request->isMethod('post')) {
            $form = $request->post();
            $action = input($form, 'action');
            $tab = $action === 'close' ? 'balance' : 'restore';
            try {
                switch ($action) {
                    case 'start':
                        $snapshot = input($form, 'snapshot');
                        if (!isset($archive['snapshots'][$snapshot])) {
                            $snapshot = $draft['snapshot'] ?? array_key_first($archive['snapshots']);
                            throw new DomainException('Выберите копию из архива смены.');
                        }
                        $steps = [];
                        break;
                    case 'apply':
                        $document = input($form, 'document');
                        $replay->apply($document);
                        $steps[] = $document;
                        break;
                    case 'undo':
                        array_pop($steps);
                        break;
                    case 'close':
                        $proposal = ['incident' => input($form, 'incident'), 'receipts' => []];
                        foreach ($archive['receipts'] as $id => $holder) {
                            $line = $form['receipts'][$id] ?? [];
                            foreach (['plate', 'seal', 'address', 'keys'] as $field) {
                                $proposal['receipts'][$id][$field] = is_array($line) ? input($line, $field) : '';
                            }
                        }
                        $replay->reconcile($proposal);
                        break;
                    default:
                        throw new DomainException('Выберите действие в рабочей копии.');
                }
                $draft = compact('snapshot', 'steps');
                if ($action === 'close') {
                    $draft['accepted'] = $proposal;
                }
                $request->session()->put('shift', $draft);
                return redirect('/shift?tab=' . $tab, 303);
            } catch (DomainException $exception) {
                $error = $action === 'close'
                    ? 'Ведомость не подписана. Данные сверки не совпали.'
                    : $exception->getMessage();
            }
        }
        $corrected = [];
        $flag = null;
        if (!$error && $tab === 'balance' && isset($draft['accepted'])) {
            $corrected = $replay->reconcile($draft['accepted']);
            $value = @file_get_contents(config('shift.flag_file'));
            abort_unless(is_string($value) && preg_match('/^DataCity\{[A-Za-z0-9_]+\}\s*$/D', $value), 503);
            $flag = trim($value);
        }
        return $this->page('shift', 'Дежурная смена', compact('archive', 'snapshot', 'steps',
            'replay', 'tab', 'error', 'proposal', 'corrected', 'flag'), $error ? 422 : 200);
    }
}
