#!/usr/bin/env python3

"""
Скрипт для предсказания типа инцидента с помощью обученной ML-модели
Используется Node.js приложением через spawn процесс

Использование: python3 predict.py "описание инцидента"
"""

import sys
import json
import pickle
import os

def load_model():
    """Загружает сохраненную модель"""
    model_path = os.path.join(os.path.dirname(__file__), 'incident_classifier.pkl')
    
    if not os.path.exists(model_path):
        return None
    
    try:
        with open(model_path, 'rb') as f:
            model = pickle.load(f)
        return model
    except Exception as e:
        print(f"Error loading model: {e}", file=sys.stderr)
        return None

def predict(description, model):
    """Предсказывает тип инцидента"""
    
    if model is None:
        return {
            'type': 'unknown',
            'confidence': 0.0,
            'alternatives': []
        }
    
    try:
        # Получаем предсказание
        prediction = model.predict([description])[0]
        
        # Получаем вероятности для всех классов
        probabilities = model.predict_proba([description])[0]
        classes = model.named_steps['classifier'].classes_
        
        # Создаем список с вероятностями
        class_probs = list(zip(classes, probabilities))
        class_probs.sort(key=lambda x: x[1], reverse=True)
        
        # Основное предсказание
        main_type = class_probs[0][0]
        main_confidence = float(class_probs[0][1])
        
        # Альтернативные предсказания
        alternatives = [
            {
                'type': str(class_name),
                'confidence': float(prob)
            }
            for class_name, prob in class_probs[1:3]
            if prob > 0.1
        ]
        
        result = {
            'type': str(main_type),
            'confidence': main_confidence,
            'alternatives': alternatives
        }
        
        return result
        
    except Exception as e:
        print(f"Error during prediction: {e}", file=sys.stderr)
        return {
            'type': 'unknown',
            'confidence': 0.0,
            'alternatives': []
        }

if __name__ == '__main__':
    # Получаем описание инцидента из stdin или аргументов
    if len(sys.argv) > 1:
        description = ' '.join(sys.argv[1:])
    else:
        description = sys.stdin.read().strip()
    
    if not description:
        print(json.dumps({
            'type': 'unknown',
            'confidence': 0.0,
            'alternatives': []
        }))
        sys.exit(0)
    
    # Загружаем модель
    model = load_model()
    
    # Предсказываем
    result = predict(description, model)
    
    # Выводим результат в JSON формате
    print(json.dumps(result))
